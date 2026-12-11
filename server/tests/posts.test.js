import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { activeMember, newMember, startApi } from './helpers.js';
import { pool } from '../src/config/db.js';

let api;
let alice; // { token, user }
let bob;

before(async () => {
  api = await startApi();
  alice = await activeMember(api, { fullName: 'Alice Abebe' });
  bob = await activeMember(api, { fullName: 'Bob Bekele' });
});
after(async () => api.stop());

const png = (w = 64, h = 48) => sharp({ create: { width: w, height: h, channels: 3, background: '#4f46e5' } }).png().toBuffer();

function form(fields = {}, files = []) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  for (const f of files) fd.append('images', new Blob([f.data], { type: f.type }), f.name);
  return fd;
}

const createText = (who, body, visibility = 'public') => api.call('POST', '/posts', { token: who.token, body: { body, visibility } });

describe('access control', () => {
  test('requires a signed-in member', async () => {
    assert.equal((await api.call('GET', '/posts/feed')).status, 401);
  });

  test('members who have not paid cannot use the feed', async () => {
    const { body } = await api.call('POST', '/auth/register', { body: newMember() });
    assert.equal((await api.call('GET', '/posts/feed', { token: body.token })).status, 403);
    assert.equal((await api.call('POST', '/posts', { token: body.token, body: { body: 'hi' } })).status, 403);
  });
});

describe('creating posts', () => {
  test('creates a text post and returns it with author and empty counters', async () => {
    const res = await createText(alice, '  Hello community!  ');
    assert.equal(res.status, 201);
    const { post } = res.body;
    assert.equal(post.body, 'Hello community!');
    assert.equal(post.author.fullName, 'Alice Abebe');
    assert.equal(post.isOwner, true);
    assert.equal(post.totalReactions, 0);
    assert.equal(post.commentCount, 0);
    assert.deepEqual(post.media, []);
  });

  test('rejects an empty post, an over-long post and an unknown visibility', async () => {
    assert.equal((await createText(alice, '   ')).body.code, 'EMPTY_POST');
    const long = await createText(alice, 'x'.repeat(5001));
    assert.equal(long.status, 422);
    assert.ok(long.body.errors.body);
    assert.equal((await createText(alice, 'hi', 'everyone')).status, 422);
  });

  test('strips control characters (NUL would otherwise crash PostgreSQL)', async () => {
    const res = await createText(alice, 'a\u0000b\u0007c\r\nd');
    assert.equal(res.status, 201);
    assert.equal(res.body.post.body, 'abc\nd');
  });

  test('uploads images: re-encoded to WebP, metadata removed, served with safe headers', async () => {
    // A JPEG carrying EXIF metadata, and a PNG.
    const jpeg = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: '#f59e0b' } })
      .jpeg()
      .withExif({ IFD0: { Copyright: 'secret-owner', Artist: 'someone' } })
      .toBuffer();
    assert.ok((await sharp(jpeg).metadata()).exif, 'test image should start with EXIF');

    const res = await api.call('POST', '/posts', {
      token: alice.token,
      body: form({ body: 'Photos!', visibility: 'public' }, [
        { data: jpeg, type: 'image/jpeg', name: 'holiday.jpg' },
        { data: await png(), type: 'image/png', name: 'square.png' },
      ]),
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const { media } = res.body.post;
    assert.equal(media.length, 2);
    assert.deepEqual([media[0].width, media[0].height], [2048, 1024]); // scaled to fit 2048
    assert.match(media[0].url, /^\/api\/uploads\/posts\/[0-9a-f-]{36}\.webp$/);

    const img = await fetch(api.origin + media[0].url);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/webp');
    assert.equal(img.headers.get('x-content-type-options'), 'nosniff');
    assert.match(img.headers.get('cache-control'), /^private/);
    const meta = await sharp(Buffer.from(await img.arrayBuffer())).metadata();
    assert.equal(meta.format, 'webp');
    assert.equal(meta.exif, undefined);

    assert.equal((await fetch(`${api.origin}/api/uploads/posts/../../package.json`)).status, 404);
    assert.equal((await fetch(`${api.origin}/api/uploads/posts/00000000-0000-0000-0000-000000000000.webp`)).status, 404);
  });

  test('allows an image-only post', async () => {
    const res = await api.call('POST', '/posts', { token: alice.token, body: form({}, [{ data: await png(), type: 'image/png', name: 'a.png' }]) });
    assert.equal(res.status, 201);
    assert.equal(res.body.post.body, '');
  });

  test('rejects a non-image disguised as an image, without storing anything', async () => {
    const before = (await pool.query('SELECT count(*)::int AS n FROM posts')).rows[0].n;
    const res = await api.call('POST', '/posts', {
      token: alice.token,
      body: form({ body: 'sneaky' }, [{ data: Buffer.from('<script>alert(1)</script>'), type: 'image/png', name: 'x.png' }]),
    });
    assert.equal(res.status, 422);
    assert.equal(res.body.code, 'INVALID_IMAGE');
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM posts')).rows[0].n, before);
  });

  test('rejects unsupported types, more than 4 images and files over 5 MB', async () => {
    const gif = await api.call('POST', '/posts', { token: alice.token, body: form({ body: 'x' }, [{ data: Buffer.from('GIF89a'), type: 'image/gif', name: 'a.gif' }]) });
    assert.equal(gif.status, 422);
    assert.equal(gif.body.code, 'UNSUPPORTED_FILE');

    const img = await png();
    const five = Array.from({ length: 5 }, (_, i) => ({ data: img, type: 'image/png', name: `${i}.png` }));
    const tooMany = await api.call('POST', '/posts', { token: alice.token, body: form({ body: 'x' }, five) });
    assert.equal(tooMany.status, 422);
    assert.equal(tooMany.body.code, 'UPLOAD_REJECTED');

    const big = await api.call('POST', '/posts', {
      token: alice.token,
      body: form({ body: 'x' }, [{ data: Buffer.alloc(5 * 1024 * 1024 + 1), type: 'image/png', name: 'big.png' }]),
    });
    assert.equal(big.status, 413);
  });
});

describe('feed', () => {
  test('pages newest-first with a cursor, without duplicates or gaps', async () => {
    const author = await activeMember(api);
    // Several posts in the same instant would share created_at; the id tie-breaker keeps order stable.
    for (let i = 1; i <= 12; i++) await createText(author, `page test ${i}`);

    const seen = [];
    let cursor = null;
    do {
      const res = await api.call('GET', `/posts/feed?limit=5${cursor ? `&cursor=${cursor}` : ''}`, { token: author.token });
      assert.equal(res.status, 200);
      assert.ok(res.body.posts.length <= 5);
      seen.push(...res.body.posts);
      cursor = res.body.nextCursor;
    } while (cursor);

    const ids = seen.map((p) => p.id);
    assert.equal(new Set(ids).size, ids.length, 'no duplicates');
    const times = seen.map((p) => Date.parse(p.createdAt));
    assert.deepEqual(times, [...times].sort((a, b) => b - a), 'newest first');
    const mine = seen.filter((p) => p.author.id === author.user.id).map((p) => p.body);
    assert.deepEqual(mine, Array.from({ length: 12 }, (_, i) => `page test ${12 - i}`));
  });

  test('rejects a malformed cursor and an out-of-range limit', async () => {
    assert.equal((await api.call('GET', '/posts/feed?cursor=not-a-cursor', { token: alice.token })).status, 422);
    assert.equal((await api.call('GET', '/posts/feed?limit=500', { token: alice.token })).status, 422);
  });

  test('friends-only and private posts are visible to their author only (until friendships exist)', async () => {
    const priv = (await createText(alice, 'just for me', 'private')).body.post;
    const friends = (await createText(alice, 'friends only', 'friends')).body.post;

    const bobFeed = (await api.call('GET', '/posts/feed?limit=50', { token: bob.token })).body.posts.map((p) => p.id);
    assert.ok(!bobFeed.includes(priv.id));
    assert.ok(!bobFeed.includes(friends.id));
    assert.equal((await api.call('GET', `/posts/${priv.id}`, { token: bob.token })).status, 404);

    const aliceFeed = (await api.call('GET', '/posts/feed?limit=50', { token: alice.token })).body.posts.map((p) => p.id);
    assert.ok(aliceFeed.includes(priv.id) && aliceFeed.includes(friends.id));
  });
});

describe('editing and deleting', () => {
  test('authors can edit their own post; others cannot', async () => {
    const post = (await createText(alice, 'first draft')).body.post;
    const edited = await api.call('PATCH', `/posts/${post.id}`, { token: alice.token, body: { body: 'final version', visibility: 'private' } });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.post.body, 'final version');
    assert.equal(edited.body.post.visibility, 'private');
    assert.ok(edited.body.post.editedAt);

    const pub = (await createText(alice, 'public post')).body.post;
    const hijack = await api.call('PATCH', `/posts/${pub.id}`, { token: bob.token, body: { body: 'hacked' } });
    assert.equal(hijack.status, 403);
    assert.equal((await api.call('GET', `/posts/${pub.id}`, { token: alice.token })).body.post.body, 'public post');
  });

  test('an edit cannot leave a text-only post empty', async () => {
    const post = (await createText(alice, 'something')).body.post;
    const res = await api.call('PATCH', `/posts/${post.id}`, { token: alice.token, body: { body: '' } });
    assert.equal(res.status, 422);
    assert.equal((await api.call('PATCH', `/posts/${post.id}`, { token: alice.token, body: {} })).status, 422);
  });

  test('deleting hides the post but keeps it for moderation; others cannot delete', async () => {
    const post = (await createText(alice, 'to be deleted')).body.post;
    assert.equal((await api.call('DELETE', `/posts/${post.id}`, { token: bob.token })).status, 403);
    assert.equal((await api.call('DELETE', `/posts/${post.id}`, { token: alice.token })).status, 204);
    assert.equal((await api.call('GET', `/posts/${post.id}`, { token: alice.token })).status, 404);
    assert.equal((await api.call('DELETE', `/posts/${post.id}`, { token: alice.token })).status, 404);
    const { rows } = await pool.query('SELECT deleted_at, deleted_by FROM posts WHERE id = $1', [post.id]);
    assert.ok(rows[0].deleted_at);
    assert.equal(rows[0].deleted_by, alice.user.id);
  });

  test('invalid post ids are rejected before reaching the database', async () => {
    assert.equal((await api.call('GET', '/posts/not-a-uuid', { token: alice.token })).status, 422);
  });
});

describe('reactions', () => {
  test('one reaction per member: add, change and remove', async () => {
    const post = (await createText(alice, 'react to me')).body.post;
    let res = await api.call('PUT', `/posts/${post.id}/reaction`, { token: bob.token, body: { type: 'like' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.myReaction, 'like');
    assert.equal(res.body.totalReactions, 1);

    res = await api.call('PUT', `/posts/${post.id}/reaction`, { token: bob.token, body: { type: 'love' } });
    assert.deepEqual([res.body.reactionCounts.like, res.body.reactionCounts.love, res.body.totalReactions], [0, 1, 1]);

    await api.call('PUT', `/posts/${post.id}/reaction`, { token: alice.token, body: { type: 'support' } });
    const seenByAlice = (await api.call('GET', `/posts/${post.id}`, { token: alice.token })).body.post;
    assert.equal(seenByAlice.totalReactions, 2);
    assert.equal(seenByAlice.myReaction, 'support');

    res = await api.call('DELETE', `/posts/${post.id}/reaction`, { token: bob.token });
    assert.equal(res.body.myReaction, null);
    assert.equal(res.body.totalReactions, 1);
  });

  test('rejects unknown reactions and reactions on posts you cannot see', async () => {
    const post = (await createText(alice, 'x')).body.post;
    assert.equal((await api.call('PUT', `/posts/${post.id}/reaction`, { token: bob.token, body: { type: 'angry' } })).status, 422);
    const priv = (await createText(alice, 'secret', 'private')).body.post;
    assert.equal((await api.call('PUT', `/posts/${priv.id}/reaction`, { token: bob.token, body: { type: 'like' } })).status, 404);
  });
});

describe('comments', () => {
  test('add, list oldest-first with paging, and count', async () => {
    const post = (await createText(alice, 'comment here')).body.post;
    for (let i = 1; i <= 7; i++) {
      const res = await api.call('POST', `/posts/${post.id}/comments`, { token: i % 2 ? bob.token : alice.token, body: { body: `comment ${i}` } });
      assert.equal(res.status, 201);
    }
    const page1 = await api.call('GET', `/posts/${post.id}/comments?limit=5`, { token: alice.token });
    assert.deepEqual(page1.body.comments.map((c) => c.body), ['comment 1', 'comment 2', 'comment 3', 'comment 4', 'comment 5']);
    const page2 = await api.call('GET', `/posts/${post.id}/comments?limit=5&cursor=${page1.body.nextCursor}`, { token: alice.token });
    assert.deepEqual(page2.body.comments.map((c) => c.body), ['comment 6', 'comment 7']);
    assert.equal(page2.body.nextCursor, null);
    assert.equal((await api.call('GET', `/posts/${post.id}`, { token: bob.token })).body.post.commentCount, 7);
  });

  test('validates comment text', async () => {
    const post = (await createText(alice, 'x')).body.post;
    assert.equal((await api.call('POST', `/posts/${post.id}/comments`, { token: bob.token, body: { body: '   ' } })).status, 422);
    assert.equal((await api.call('POST', `/posts/${post.id}/comments`, { token: bob.token, body: { body: 'y'.repeat(1001) } })).status, 422);
  });

  test('comment authors and post authors can delete; nobody else can', async () => {
    const carol = await activeMember(api);
    const post = (await createText(alice, 'moderate me')).body.post;
    const bobs = (await api.call('POST', `/posts/${post.id}/comments`, { token: bob.token, body: { body: 'from bob' } })).body.comment;
    const carols = (await api.call('POST', `/posts/${post.id}/comments`, { token: carol.token, body: { body: 'from carol' } })).body.comment;

    assert.equal(bobs.canDelete, true);
    assert.equal((await api.call('DELETE', `/comments/${bobs.id}`, { token: carol.token })).status, 403);
    assert.equal((await api.call('DELETE', `/comments/${bobs.id}`, { token: bob.token })).status, 204);
    assert.equal((await api.call('DELETE', `/comments/${carols.id}`, { token: alice.token })).status, 204); // post author
    const left = (await api.call('GET', `/posts/${post.id}/comments`, { token: alice.token })).body.comments;
    assert.equal(left.length, 0);
  });

  test("cannot comment on a post you can't see", async () => {
    const priv = (await createText(alice, 'secret', 'private')).body.post;
    assert.equal((await api.call('POST', `/posts/${priv.id}/comments`, { token: bob.token, body: { body: 'hi' } })).status, 404);
    assert.equal((await api.call('GET', `/posts/${priv.id}/comments`, { token: bob.token })).status, 404);
  });
});

describe('suggested members', () => {
  test('lists other active members, never the viewer', async () => {
    const res = await api.call('GET', '/members/suggested', { token: alice.token });
    assert.equal(res.status, 200);
    assert.ok(res.body.members.every((m) => m.id !== alice.user.id));
  });
});
