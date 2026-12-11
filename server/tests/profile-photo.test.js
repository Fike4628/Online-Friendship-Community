import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { onboardedMember, startApi } from './helpers.js';

let api;
let alice;
let bob;

const png = (w = 900, h = 600) => sharp({ create: { width: w, height: h, channels: 3, background: '#2a7' } }).png().toBuffer();
function upload(token, data, type = 'image/png', field = 'photo') {
  const fd = new FormData();
  fd.append(field, new Blob([data], { type }), 'me.png');
  return api.call('POST', '/profile/avatar', { token, body: fd });
}

before(async () => {
  api = await startApi();
  alice = await onboardedMember(api);
  bob = await onboardedMember(api);
});
after(() => api.stop());

describe('profile photo', () => {
  test('members start without a photo', async () => {
    assert.equal(alice.user.avatarUrl, null);
  });

  test('upload stores a square WebP and shows it on the account, profile, cards and posts', async () => {
    const { status, body } = await upload(alice.token, await png());
    assert.equal(status, 200);
    const url = body.user.avatarUrl;
    assert.match(url, /^\/api\/uploads\/avatars\/[0-9a-f-]{36}\.webp$/);

    const img = await fetch(api.origin + url);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/webp');
    const meta = await sharp(Buffer.from(await img.arrayBuffer())).metadata();
    assert.equal(meta.width, 400);
    assert.equal(meta.height, 400);

    assert.equal((await api.call('GET', '/auth/me', { token: alice.token })).body.user.avatarUrl, url);
    const profile = await api.call('GET', `/members/${alice.user.username}`, { token: bob.token });
    assert.equal(profile.body.member.avatarUrl, url);

    const post = await api.call('POST', '/posts', { token: alice.token, body: { body: 'Photo test', visibility: 'public' } });
    assert.equal(post.body.post.author.avatarUrl, url);
    const comment = await api.call('POST', `/posts/${post.body.post.id}/comments`, { token: alice.token, body: { body: 'Nice' } });
    assert.equal(comment.body.comment.author.avatarUrl, url);
  });

  test('a new photo replaces the old file', async () => {
    const first = (await api.call('GET', '/auth/me', { token: alice.token })).body.user.avatarUrl;
    const { body } = await upload(alice.token, await png(300, 300));
    assert.notEqual(body.user.avatarUrl, first);
    assert.equal((await fetch(api.origin + first)).status, 404);
  });

  test('non-images and missing files are refused', async () => {
    assert.equal((await upload(bob.token, Buffer.from('not an image'), 'image/png')).status, 422);
    assert.equal((await upload(bob.token, Buffer.from('hello'), 'text/plain')).status, 422);
    assert.equal((await upload(bob.token, await png(), 'image/png', 'other')).status, 422);
    assert.equal((await api.call('POST', '/profile/avatar', { token: bob.token, body: {} })).status, 422);
  });

  test('the photo can be removed', async () => {
    const url = (await api.call('GET', '/auth/me', { token: alice.token })).body.user.avatarUrl;
    const res = await api.call('DELETE', '/profile/avatar', { token: alice.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.avatarUrl, null);
    assert.equal((await fetch(api.origin + url)).status, 404);
  });

  test('signed-out visitors cannot upload', async () => {
    const fd = new FormData();
    fd.append('photo', new Blob([await png()], { type: 'image/png' }), 'x.png');
    assert.equal((await api.call('POST', '/profile/avatar', { body: fd })).status, 401);
  });
});

describe('photo moderation', () => {
  test('a moderator can remove a member photo; the member is notified', async () => {
    const { makeAdmin } = await import('../src/utils/makeAdmin.js');
    const contact = `photomod.${Date.now()}@example.com`;
    const mod = await onboardedMember(api, { contact });
    await makeAdmin(mod.user.username, 'moderator');
    const modToken = (await api.call('POST', '/auth/login', { body: { contact, password: 'Friends2026' } })).body.token;

    const { body } = await upload(bob.token, await png());
    const url = body.user.avatarUrl;
    const detail = await api.call('GET', `/admin/users/${bob.user.id}`, { token: modToken });
    assert.equal(detail.body.user.avatarUrl, url);

    assert.equal((await api.call('POST', `/admin/users/${bob.user.id}/remove-photo`, { token: alice.token, body: { reason: 'Not allowed' } })).status, 403);
    const res = await api.call('POST', `/admin/users/${bob.user.id}/remove-photo`, { token: modToken, body: { reason: 'Photos must show a person, not an advert.' } });
    assert.equal(res.status, 204);
    assert.equal((await api.call('GET', '/auth/me', { token: bob.token })).body.user.avatarUrl, null);
    assert.equal((await fetch(api.origin + url)).status, 404);
    const notes = await api.call('GET', '/notifications', { token: bob.token });
    assert.equal(notes.body.notifications[0].type, 'content_removed');
    assert.equal(notes.body.notifications[0].data.kind, 'profile photo');
    assert.equal((await api.call('POST', `/admin/users/${bob.user.id}/remove-photo`, { token: modToken, body: { reason: 'Again please' } })).status, 409);
  });
});
