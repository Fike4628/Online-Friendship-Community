import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { newMember, onboardedMember, startApi } from './helpers.js';
import { pool } from '../src/config/db.js';

let api;
let alice;
let bob;
let carol;

before(async () => {
  api = await startApi();
  alice = await onboardedMember(api, { fullName: 'Alice Abebe' }, { interests: ['Music', 'Art'] });
  bob = await onboardedMember(api, { fullName: 'Bob Bekele' }, { interests: ['Music'] });
  carol = await onboardedMember(api, { fullName: 'Carol Chala' });
});
after(async () => api.stop());

const as = (who) => ({
  get: (path) => api.call('GET', path, { token: who.token }),
  post: (path, body) => api.call('POST', path, { token: who.token, body }),
  put: (path, body) => api.call('PUT', path, { token: who.token, body }),
  patch: (path, body) => api.call('PATCH', path, { token: who.token, body }),
  del: (path) => api.call('DELETE', path, { token: who.token }),
});

async function befriend(a, b) {
  await as(a).post('/friends/requests', { userId: b.user.id });
  const res = await as(b).post(`/friends/requests/${a.user.id}/accept`);
  assert.equal(res.status, 200, JSON.stringify(res.body));
}

describe('access', () => {
  test('community features need a signed-in, paid member', async () => {
    for (const path of ['/friends', '/conversations', '/groups', '/events', '/saved', '/notifications', '/explore', '/search?q=al']) {
      assert.equal((await api.call('GET', path)).status, 401, path);
    }
    const { body } = await api.call('POST', '/auth/register', { body: newMember() });
    assert.equal((await api.call('GET', '/friends', { token: body.token })).status, 403);
    assert.equal((await api.call('GET', '/groups', { token: body.token })).status, 403);
  });

  test('unknown API paths are still 404', async () => {
    assert.equal((await api.call('GET', '/no-such-thing')).status, 404);
  });
});

describe('profiles', () => {
  test('view a member profile and edit your own', async () => {
    const res = await as(bob).get(`/members/${alice.user.username}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.member.fullName, 'Alice Abebe');
    assert.deepEqual(res.body.member.interests, ['Music', 'Art']);

    const upd = await as(alice).patch('/profile', { location: 'Addis Ababa', occupation: 'Designer', bio: 'Hi!' });
    assert.equal(upd.status, 200, JSON.stringify(upd.body));
    const again = await as(bob).get(`/members/${alice.user.username}`);
    assert.equal(again.body.member.location, 'Addis Ababa');
    assert.equal(again.body.member.bio, 'Hi!');
  });

  test('a private profile hides details from others', async () => {
    await as(carol).patch('/settings/privacy', { profileVisibility: 'private' });
    const res = await as(bob).get(`/members/${carol.user.username}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.member.profileVisible, false);
    assert.equal(res.body.member.bio ?? null, null);
    await as(carol).patch('/settings/privacy', { profileVisibility: 'community' });
  });

  test('unknown members are 404', async () => {
    assert.equal((await as(bob).get('/members/nobody_here_123')).status, 404);
  });
});

describe('friends', () => {
  test('send, see, decline', async () => {
    const sent = await as(alice).post('/friends/requests', { userId: carol.user.id });
    assert.equal(sent.status, 201);
    assert.equal(sent.body.friendship, 'request_sent');
    const dup = await as(alice).post('/friends/requests', { userId: carol.user.id });
    assert.equal(dup.status, 409);

    const carolView = await as(carol).get('/friends');
    assert.ok(carolView.body.incoming.some((r) => r.id === alice.user.id));
    const aliceView = await as(alice).get('/friends');
    assert.ok(aliceView.body.outgoing.some((r) => r.id === carol.user.id));

    const counters = await as(carol).get('/notifications/counters');
    assert.ok(counters.body.friendRequests >= 1, JSON.stringify(counters.body));

    assert.equal((await as(carol).post(`/friends/requests/${alice.user.id}/decline`)).status, 200);
    assert.equal((await as(carol).get('/friends')).body.incoming.length, 0);
  });

  test('send, cancel', async () => {
    await as(alice).post('/friends/requests', { userId: carol.user.id });
    assert.equal((await as(alice).del(`/friends/requests/${carol.user.id}`)).status, 200);
    assert.equal((await as(carol).get('/friends')).body.incoming.length, 0);
  });

  test('accept, then remove', async () => {
    await befriend(alice, bob);
    assert.ok((await as(alice).get('/friends')).body.friends.some((f) => f.id === bob.user.id));
    const notes = await as(alice).get('/notifications');
    assert.ok(notes.body.notifications.some((n) => n.type === 'friend_accepted'), JSON.stringify(notes.body));
    assert.equal((await as(alice).del(`/friends/${bob.user.id}`)).status, 200);
    assert.ok(!(await as(alice).get('/friends')).body.friends.some((f) => f.id === bob.user.id));
  });

  test('a request to someone who already asked you makes you friends', async () => {
    await as(carol).post('/friends/requests', { userId: bob.user.id });
    const res = await as(bob).post('/friends/requests', { userId: carol.user.id });
    assert.equal(res.body.friendship, 'friends');
    await as(bob).del(`/friends/${carol.user.id}`);
  });

  test('cannot befriend yourself; requests can be turned off', async () => {
    assert.equal((await as(alice).post('/friends/requests', { userId: alice.user.id })).status, 422);
    await as(carol).patch('/settings/privacy', { friendRequestsFrom: 'nobody' });
    const res = await as(alice).post('/friends/requests', { userId: carol.user.id });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'REQUESTS_CLOSED');
    await as(carol).patch('/settings/privacy', { friendRequestsFrom: 'everyone' });
  });

  test('friends-only posts are visible to friends only', async () => {
    const { body } = await as(alice).post('/posts', { body: 'Only for friends', visibility: 'friends' });
    assert.equal((await as(bob).get(`/posts/${body.post.id}`)).status, 404);
    await befriend(alice, bob);
    assert.equal((await as(bob).get(`/posts/${body.post.id}`)).status, 200);
    assert.equal((await as(carol).get(`/posts/${body.post.id}`)).status, 404);
  });
});

describe('messages', () => {
  test('friends can message each other; read state is tracked', async () => {
    const open = await as(alice).post('/conversations', { userId: bob.user.id });
    assert.equal(open.status, 200, JSON.stringify(open.body));
    const id = open.body.conversation.id;
    const sent = await as(alice).post(`/conversations/${id}/messages`, { body: 'Hi Bob!' });
    assert.equal(sent.status, 201);
    assert.equal((await as(bob).get('/notifications/counters')).body.messages, 1);

    const list = await as(bob).get('/conversations');
    assert.equal(list.body.conversations[0].lastMessage.body, 'Hi Bob!');
    const msgs = await as(bob).get(`/conversations/${id}/messages`);
    assert.equal(msgs.body.messages[0].body, 'Hi Bob!');
    assert.equal(msgs.body.messages[0].mine, false);
    assert.equal((await as(bob).post(`/conversations/${id}/read`)).status, 204);
    assert.equal((await as(bob).get('/notifications/counters')).body.messages, 0);
  });

  test('outsiders cannot read or write a conversation', async () => {
    const { body } = await as(alice).post('/conversations', { userId: bob.user.id });
    const id = body.conversation.id;
    assert.equal((await as(carol).get(`/conversations/${id}/messages`)).status, 404);
    assert.equal((await as(carol).post(`/conversations/${id}/messages`, { body: 'sneaky' })).status, 404);
  });

  test('only friends can be messaged', async () => {
    const res = await as(alice).post('/conversations', { userId: carol.user.id });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'NOT_FRIENDS');
  });

  test('members can turn messages off', async () => {
    const { body } = await as(alice).post('/conversations', { userId: bob.user.id });
    await as(bob).patch('/settings/privacy', { messagesFrom: 'nobody' });
    const res = await as(alice).post(`/conversations/${body.conversation.id}/messages`, { body: 'Hello?' });
    assert.equal(res.body.code, 'MESSAGES_CLOSED');
    await as(bob).patch('/settings/privacy', { messagesFrom: 'friends' });
  });
});

describe('notifications', () => {
  test('reactions and comments notify the author; mark read', async () => {
    const { body } = await as(carol).post('/posts', { body: 'Carol post', visibility: 'public' });
    await as(alice).put(`/posts/${body.post.id}/reaction`, { type: 'love' });
    await as(alice).post(`/posts/${body.post.id}/comments`, { body: 'Nice' });
    const list = await as(carol).get('/notifications');
    const types = list.body.notifications.map((n) => n.type);
    assert.ok(types.includes('post_reaction') && types.includes('post_comment'), types.join());
    const before = (await as(carol).get('/notifications/counters')).body.notifications;
    assert.ok(before >= 2);
    assert.equal((await as(carol).post(`/notifications/${list.body.notifications[0].id}/read`)).status, 204);
    assert.equal((await as(carol).get('/notifications/counters')).body.notifications, before - 1);
    assert.equal((await as(carol).post('/notifications/read-all')).status, 204);
    assert.equal((await as(carol).get('/notifications/counters')).body.notifications, 0);
  });

  test('notification preferences are respected', async () => {
    await as(carol).patch('/settings/notifications', { reactions: false });
    const { body } = await as(carol).post('/posts', { body: 'Quiet post', visibility: 'public' });
    await as(bob).put(`/posts/${body.post.id}/reaction`, { type: 'like' });
    assert.equal((await as(carol).get('/notifications/counters')).body.notifications, 0);
    await as(carol).patch('/settings/notifications', { reactions: true });
  });

  test("another member's notification cannot be marked", async () => {
    const list = await as(carol).get('/notifications');
    assert.equal((await as(bob).post(`/notifications/${list.body.notifications[0].id}/read`)).status, 404);
  });
});

describe('saved posts and reports', () => {
  test('save and unsave a visible post', async () => {
    const { body } = await as(bob).post('/posts', { body: 'Save me', visibility: 'public' });
    assert.equal((await as(alice).put(`/saved/${body.post.id}`)).status, 200);
    const saved = await as(alice).get('/saved');
    assert.equal(saved.body.posts[0].id, body.post.id);
    assert.equal(saved.body.posts[0].saved, true);
    assert.equal((await as(alice).del(`/saved/${body.post.id}`)).status, 200);
    assert.equal((await as(alice).get('/saved')).body.posts.length, 0);
  });

  test("a post you can't see can't be saved", async () => {
    const { body } = await as(carol).post('/posts', { body: 'Just me', visibility: 'private' });
    assert.equal((await as(alice).put(`/saved/${body.post.id}`)).status, 404);
  });

  test('report a post once; not your own', async () => {
    const { body } = await as(carol).post('/posts', { body: 'Buy cheap followers now', visibility: 'public' });
    const first = await as(alice).post('/reports', { targetType: 'post', targetId: body.post.id, reason: 'spam' });
    assert.equal(first.status, 201, JSON.stringify(first.body));
    const again = await as(alice).post('/reports', { targetType: 'post', targetId: body.post.id, reason: 'spam' });
    assert.equal(again.status, 409);
    const own = await as(carol).post('/reports', { targetType: 'post', targetId: body.post.id, reason: 'spam' });
    assert.equal(own.status, 422);
    const user = await as(alice).post('/reports', { targetType: 'user', targetId: carol.user.id, reason: 'fake_account' });
    assert.equal(user.status, 201, JSON.stringify(user.body));
  });
});

describe('groups', () => {
  let group;
  test('create, list, view', async () => {
    const res = await as(alice).post('/groups', { name: 'Addis Readers', description: 'Books', category: 'Learning' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    group = res.body.group;
    assert.equal(group.membership.role, 'owner');
    const dup = await as(bob).post('/groups', { name: 'addis readers', category: 'Learning' });
    assert.equal(dup.status, 409);
    const list = await as(bob).get('/groups?q=readers');
    assert.ok(list.body.groups.some((g) => g.id === group.id));
    assert.equal((await as(bob).get(`/groups/${group.id}`)).status, 200);
  });

  test('join a public group, post in it, leave', async () => {
    const locked = await as(bob).get(`/groups/${group.id}/posts`);
    assert.equal(locked.body.locked, true);
    assert.equal((await as(bob).post(`/groups/${group.id}/posts`, { body: 'Hi' })).status, 403);

    const join = await as(bob).post(`/groups/${group.id}/join`);
    assert.equal(join.status, 200);
    const post = await as(bob).post(`/groups/${group.id}/posts`, { body: 'Hello readers' });
    assert.equal(post.status, 201, JSON.stringify(post.body));
    const posts = await as(alice).get(`/groups/${group.id}/posts`);
    assert.equal(posts.body.posts[0].body, 'Hello readers');
    // Group posts stay out of the main feed and out of sight of non-members.
    assert.ok(!(await as(alice).get('/posts/feed')).body.posts.some((p) => p.id === post.body.post.id));
    assert.equal((await as(carol).get(`/posts/${post.body.post.id}`)).status, 404);

    assert.equal((await as(bob).post(`/groups/${group.id}/leave`)).status, 200);
    assert.equal((await as(alice).post(`/groups/${group.id}/leave`)).body.code, 'OWNER_CANNOT_LEAVE');
  });

  test('private groups need approval; managers manage members', async () => {
    const { body } = await as(alice).post('/groups', { name: 'Quiet Circle', category: 'Friendship', privacy: 'private' });
    const id = body.group.id;
    const join = await as(carol).post(`/groups/${id}/join`);
    assert.equal(join.body.membership.status, 'pending');
    assert.equal((await as(carol).get(`/groups/${id}/members?status=pending`)).status, 403);
    const pending = await as(alice).get(`/groups/${id}/members?status=pending`);
    assert.ok(pending.body.members.some((m) => m.id === carol.user.id));
    assert.equal((await as(carol).post(`/groups/${id}/members/${carol.user.id}/approve`)).status, 403);
    assert.equal((await as(alice).post(`/groups/${id}/members/${carol.user.id}/approve`)).status, 204);
    assert.equal((await as(alice).put(`/groups/${id}/members/${carol.user.id}/role`, { role: 'admin' })).status, 204);
    assert.equal((await as(carol).patch(`/groups/${id}`, { description: 'Updated by a group admin' })).status, 200);
    assert.equal((await as(carol).del(`/groups/${id}`)).status, 403);
    assert.equal((await as(alice).del(`/groups/${id}/members/${carol.user.id}`)).status, 204);
    assert.equal((await as(alice).del(`/groups/${id}`)).status, 204);
    assert.equal((await as(alice).get(`/groups/${id}`)).status, 404);
  });
});

describe('events', () => {
  const soon = (h) => new Date(Date.now() + h * 3600_000).toISOString();
  let event;
  test('create, list, join, leave, capacity', async () => {
    const res = await as(alice).post('/events', {
      title: 'Online meetup', description: 'Say hi', startsAt: soon(24), endsAt: soon(26), onlineUrl: 'https://meet.example.com/abc', capacity: 1,
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    event = res.body.event;
    const shown = await as(bob).get(`/events/${event.id}`);
    assert.equal(shown.body.event.onlineUrl ?? null, null, 'the link is only for attendees');

    assert.equal((await as(bob).post(`/events/${event.id}/join`)).status, 200);
    assert.equal((await as(bob).get(`/events/${event.id}`)).body.event.onlineUrl, 'https://meet.example.com/abc');
    const full = await as(carol).post(`/events/${event.id}/join`);
    assert.equal(full.body.code, 'EVENT_FULL');
    assert.ok((await as(bob).get('/events?scope=going')).body.events.some((e) => e.id === event.id));
    assert.equal((await as(bob).del(`/events/${event.id}/join`)).status, 200);
    assert.equal((await as(carol).post(`/events/${event.id}/join`)).status, 200);
  });

  test('validation and organiser-only changes', async () => {
    const past = await as(alice).post('/events', { title: 'Old', startsAt: soon(-2), location: 'Addis' });
    assert.equal(past.status, 422);
    const noPlace = await as(alice).post('/events', { title: 'Nowhere', startsAt: soon(5) });
    assert.equal(noPlace.status, 422);
    assert.equal((await as(bob).patch(`/events/${event.id}`, { title: 'Hijacked' })).status, 403);
    assert.equal((await as(alice).patch(`/events/${event.id}`, { title: 'Online meetup (updated)' })).status, 200);
  });

  test('cancelling tells attendees and stops joining', async () => {
    assert.equal((await as(alice).post(`/events/${event.id}/cancel`)).status, 200);
    const notes = await as(carol).get('/notifications');
    assert.ok(notes.body.notifications.some((n) => n.type === 'event_cancelled'));
    assert.equal((await as(bob).post(`/events/${event.id}/join`)).body.code, 'EVENT_CANCELLED');
  });
});

describe('search and explore', () => {
  test('search finds members, posts and groups', async () => {
    await as(bob).post('/posts', { body: 'Searching for zebra friends', visibility: 'public' });
    const res = await as(alice).get('/search?q=zebra');
    assert.equal(res.status, 200);
    assert.ok(res.body.posts.some((p) => p.body.includes('zebra')));
    const people = await as(alice).get('/search?q=Bekele&type=members');
    assert.ok(people.body.members.some((m) => m.id === bob.user.id));
    const groups = await as(alice).get('/search?q=Readers&type=groups');
    assert.ok(groups.body.groups.length >= 1);
    assert.equal((await as(alice).get('/search?q=a')).status, 422);
    // LIKE wildcards are treated as text.
    assert.equal((await as(alice).get('/search?q=%25%25&type=posts')).body.posts.length, 0);
  });

  test('explore returns real data', async () => {
    const res = await as(alice).get('/explore');
    assert.equal(res.status, 200);
    for (const key of ['trendingPosts', 'members', 'groups', 'events']) assert.ok(Array.isArray(res.body[key]), key);
  });
});

describe('settings', () => {
  test('read and change account details', async () => {
    const s = await as(carol).get('/settings');
    assert.equal(s.status, 200);
    assert.ok(s.body.privacy && s.body.notifications && s.body.account);
    const res = await as(carol).patch('/settings/account', { username: `carol_${Date.now() % 100000}` });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const taken = await as(carol).patch('/settings/account', { username: alice.user.username });
    assert.equal(taken.status, 409);
  });

  test('changing the password signs out other sessions', async () => {
    const m = await onboardedMember(api);
    const wrong = await as(m).post('/settings/password', { currentPassword: 'nope', newPassword: 'NewPass2026' });
    assert.equal(wrong.body.code, 'WRONG_PASSWORD');
    const ok = await as(m).post('/settings/password', { currentPassword: 'Friends2026', newPassword: 'NewPass2026' });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal((await as(m).get('/settings')).status, 401, 'old token no longer works');
    assert.equal((await api.call('GET', '/settings', { token: ok.body.token })).status, 200);
  });

  test('sign out everywhere', async () => {
    const m = await onboardedMember(api);
    const res = await as(m).post('/settings/sign-out-everywhere');
    assert.ok(res.status < 300);
    assert.equal((await as(m).get('/friends')).status, 401);
  });
});

describe('help and support', () => {
  test('community rules are public', async () => {
    const res = await api.call('GET', '/rules');
    assert.equal(res.status, 200);
    assert.equal(res.body.rules.length, 10);
    assert.equal(res.body.conditions.length, 2);
  });

  test('visitors and members can send a support request', async () => {
    const visitor = await api.call('POST', '/support/tickets', {
      body: { name: 'Guest', contact: 'guest@example.com', category: 'payment', subject: 'Payment question', message: 'How do I pay with Telebirr?' },
    });
    assert.equal(visitor.status, 201, JSON.stringify(visitor.body));
    const mine = await as(alice).post('/support/tickets', {
      name: 'Alice', contact: 'alice@example.com', category: 'technical', subject: 'Bug report', message: 'The page did not load once.',
    });
    assert.equal(mine.status, 201);
    const list = await as(alice).get('/support/tickets');
    assert.equal(list.body.tickets.length, 1);
    assert.equal(list.body.tickets[0].subject, 'Bug report');
    const bad = await api.call('POST', '/support/tickets', { body: { name: 'x', contact: 'nope', category: 'other', subject: 'a', message: 'b' } });
    assert.equal(bad.status, 422);
  });
});

describe('data stays in PostgreSQL', () => {
  test('rows were written', async () => {
    const { rows } = await pool.query(`SELECT
      (SELECT count(*)::int FROM friendships) AS friendships, (SELECT count(*)::int FROM messages) AS messages,
      (SELECT count(*)::int FROM groups) AS groups, (SELECT count(*)::int FROM events) AS events,
      (SELECT count(*)::int FROM reports) AS reports, (SELECT count(*)::int FROM support_tickets) AS tickets`);
    for (const [k, v] of Object.entries(rows[0])) assert.ok(v > 0, k);
  });
});
