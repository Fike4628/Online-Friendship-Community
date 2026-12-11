import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { onboardedMember, startApi } from './helpers.js';
import { makeAdmin } from '../src/utils/makeAdmin.js';
import { pool } from '../src/config/db.js';

let api;
let admin;
let mod;
let member;
let other;

const as = (who) => ({
  get: (path) => api.call('GET', path, { token: who.token }),
  post: (path, body) => api.call('POST', path, { token: who.token, body }),
  put: (path, body) => api.call('PUT', path, { token: who.token, body }),
  patch: (path, body) => api.call('PATCH', path, { token: who.token, body }),
  del: (path) => api.call('DELETE', path, { token: who.token }),
});

/** Promote through the console command, then sign in again (promotion ends old sessions). */
async function promote(m, role) {
  await makeAdmin(m.user.username, role);
  const { body } = await api.call('POST', '/auth/login', { body: { contact: m.contact, password: 'Friends2026' } });
  return { ...m, token: body.token };
}

async function staffMember(role) {
  const contact = `${role}.${Date.now()}@example.com`;
  return promote({ ...(await onboardedMember(api, { contact })), contact }, role);
}

before(async () => {
  api = await startApi();
  admin = await staffMember('admin');
  mod = await staffMember('moderator');
  member = await onboardedMember(api, { fullName: 'Plain Member' });
  other = await onboardedMember(api, { fullName: 'Other Member', contact: 'other.member@example.com' });
});
after(async () => api.stop());

describe('admin access control (enforced by the server)', () => {
  const staffPaths = ['/admin/overview', '/admin/users', '/admin/posts', '/admin/reports', '/admin/groups', '/admin/events', '/admin/tickets'];
  const adminPaths = ['/admin/payments', '/admin/audit', '/admin/announcements'];

  test('anonymous requests are rejected', async () => {
    for (const p of [...staffPaths, ...adminPaths]) assert.equal((await api.call('GET', p)).status, 401, p);
  });

  test('ordinary members get 403 on every admin API', async () => {
    for (const p of [...staffPaths, ...adminPaths]) assert.equal((await as(member).get(p)).status, 403, p);
    assert.equal((await as(member).post(`/admin/users/${other.user.id}/suspend`, { reason: 'Trying it' })).status, 403);
    assert.equal((await as(member).put(`/admin/users/${member.user.id}/role`, { role: 'admin' })).status, 403);
    assert.equal((await as(member).post('/admin/rules', { section: 'rule', title: 'Mine', body: 'My rule' })).status, 403);
  });

  test('moderators reach moderation tools but not admin-only ones', async () => {
    for (const p of staffPaths) assert.equal((await as(mod).get(p)).status, 200, p);
    for (const p of adminPaths) assert.equal((await as(mod).get(p)).status, 403, p);
    assert.equal((await as(mod).post(`/admin/users/${other.user.id}/suspend`, { reason: 'No rights' })).status, 403);
    assert.equal((await as(mod).put(`/admin/users/${mod.user.id}/role`, { role: 'admin' })).status, 403);
  });

  test('administrators reach everything', async () => {
    for (const p of [...staffPaths, ...adminPaths]) assert.equal((await as(admin).get(p)).status, 200, p);
  });

  test('a demoted admin loses access at once', async () => {
    const temp = await staffMember('admin');
    assert.equal((await as(temp).get('/admin/audit')).status, 200);
    assert.equal((await as(admin).put(`/admin/users/${temp.user.id}/role`, { role: 'member' })).status, 204);
    assert.equal((await as(temp).get('/admin/overview')).status, 403);
  });

  test('admin actions are validated', async () => {
    assert.equal((await as(admin).post(`/admin/users/${other.user.id}/suspend`, {})).status, 422);
    assert.equal((await as(admin).get('/admin/users/not-a-uuid')).status, 422);
    assert.equal((await as(admin).put(`/admin/users/${other.user.id}/role`, { role: 'king' })).status, 422);
  });
});

describe('overview and members', () => {
  test('overview statistics come from the database', async () => {
    const { body } = await as(admin).get('/admin/overview');
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM users');
    assert.equal(body.members.total, rows[0].n);
    assert.ok(body.payments, 'admins see payment totals');
    assert.equal((await as(mod).get('/admin/overview')).body.payments ?? null, null, 'moderators do not');
  });

  test('search, filter and paginate members', async () => {
    const found = await as(admin).get('/admin/users?q=Plain');
    assert.equal(found.body.total, 1);
    assert.equal(found.body.items[0].id, member.user.id);
    const staff = await as(admin).get('/admin/users?role=moderator');
    assert.ok(staff.body.items.every((u) => u.role === 'moderator'));
    const page = await as(admin).get('/admin/users?pageSize=2&page=2');
    assert.equal(page.body.page, 2);
    assert.ok(page.body.items.length <= 2);
    assert.ok(page.body.totalPages >= 2);
    const detail = await as(mod).get(`/admin/users/${member.user.id}`);
    assert.equal(detail.status, 200);
  });

  test('suspend signs the member out; activate restores access', async () => {
    const res = await as(admin).post(`/admin/users/${other.user.id}/suspend`, { reason: 'Spam accounts' });
    assert.equal(res.status, 204, JSON.stringify(res.body));
    assert.equal((await as(other).get('/friends')).status, 401);
    const login = await api.call('POST', '/auth/login', { body: { contact: 'other.member@example.com', password: 'Friends2026' } });
    assert.equal(login.status, 403, 'a suspended member cannot sign in');
    assert.equal((await as(admin).post(`/admin/users/${admin.user.id}/suspend`, { reason: 'Myself' })).body.code, 'SELF_ACTION');
    assert.equal((await as(admin).post(`/admin/users/${other.user.id}/activate`)).status, 204);
    const back = await api.call('POST', '/auth/login', { body: { contact: 'other.member@example.com', password: 'Friends2026' } });
    assert.equal(back.status, 200);
    other.token = back.body.token;
    const { rows } = await pool.query('SELECT status FROM users WHERE id = $1', [other.user.id]);
    assert.equal(rows[0].status, 'active', 'paid member goes back to active');
  });

  test('warnings notify the member', async () => {
    assert.equal((await as(mod).post(`/admin/users/${member.user.id}/warn`, { message: 'Please keep it friendly.' })).status, 204);
    const notes = await as(member).get('/notifications');
    assert.ok(notes.body.notifications.some((n) => n.type === 'warning'));
  });

  test('admins cannot change their own role', async () => {
    const res = await as(admin).put(`/admin/users/${admin.user.id}/role`, { role: 'member' });
    assert.equal(res.body.code, 'SELF_ACTION');
  });
});

describe('content and reports', () => {
  test('remove and restore a post', async () => {
    const { body } = await as(member).post('/posts', { body: 'Questionable post', visibility: 'public' });
    assert.equal((await as(mod).post(`/admin/posts/${body.post.id}/remove`, { reason: 'Breaks rule 5' })).status, 204);
    assert.equal((await as(other).get(`/posts/${body.post.id}`)).status, 404);
    const removed = await as(mod).get('/admin/posts?status=removed');
    assert.ok(removed.body.items.some((p) => p.id === body.post.id));
    assert.equal((await as(mod).post(`/admin/posts/${body.post.id}/restore`)).status, 204);
    assert.equal((await as(other).get(`/posts/${body.post.id}`)).status, 200);
  });

  test('resolve a report by removing the content; reporters are told', async () => {
    const { body } = await as(member).post('/posts', { body: 'Buy followers cheap', visibility: 'public' });
    await as(other).post('/reports', { targetType: 'post', targetId: body.post.id, reason: 'spam' });
    const open = await as(mod).get('/admin/reports?status=open');
    const report = open.body.items.find((r) => r.targetId === body.post.id);
    assert.ok(report);
    const res = await as(mod).post(`/admin/reports/${report.id}/resolve`, { action: 'remove_content', note: 'Spam' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.report.status, 'resolved');
    assert.equal((await as(other).get(`/posts/${body.post.id}`)).status, 404);
    const notes = await as(other).get('/notifications');
    assert.ok(notes.body.notifications.some((n) => n.type === 'report_resolved'));
    const again = await as(mod).post(`/admin/reports/${report.id}/resolve`, { action: 'dismiss' });
    assert.equal(again.status, 409);
  });

  test('moderators cannot suspend through a report', async () => {
    await as(other).post('/reports', { targetType: 'user', targetId: member.user.id, reason: 'harassment' });
    const open = await as(mod).get('/admin/reports?status=open&type=user');
    const res = await as(mod).post(`/admin/reports/${open.body.items[0].id}/resolve`, { action: 'suspend_user' });
    assert.equal(res.status, 403);
    assert.equal((await as(mod).post(`/admin/reports/${open.body.items[0].id}/resolve`, { action: 'dismiss' })).status, 200);
  });

  test('remove groups and events', async () => {
    const g = await as(member).post('/groups', { name: 'Spam Group', category: 'Other' });
    assert.equal((await as(mod).post(`/admin/groups/${g.body.group.id}/remove`, { reason: 'Spam' })).status, 204);
    assert.equal((await as(member).get(`/groups/${g.body.group.id}`)).status, 404);
    const e = await as(member).post('/events', { title: 'Spam event', startsAt: new Date(Date.now() + 86400000).toISOString(), location: 'Addis' });
    assert.equal((await as(mod).post(`/admin/events/${e.body.event.id}/remove`, { reason: 'Spam' })).status, 204);
    assert.equal((await as(member).get(`/events/${e.body.event.id}`)).status, 404);
  });
});

describe('rules, announcements, support, payments, audit', () => {
  test('rules are managed by admins and shown publicly', async () => {
    const created = await as(admin).post('/admin/rules', { section: 'rule', title: 'Be kind', body: 'Always be kind.' });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const id = created.body.rule.id;
    assert.ok((await api.call('GET', '/rules')).body.rules.some((r) => r.title === 'Be kind'));
    assert.equal((await as(admin).patch(`/admin/rules/${id}`, { title: 'Be very kind' })).status, 200);
    assert.equal((await as(admin).del(`/admin/rules/${id}`)).status, 204);
    assert.equal((await api.call('GET', '/rules')).body.rules.length, 10);
  });

  test('published announcements reach members', async () => {
    const draft = await as(admin).post('/admin/announcements', { title: 'Coming soon', body: 'Draft only', published: false });
    const live = await as(admin).post('/admin/announcements', { title: 'Welcome week', body: 'Join our events!', published: true });
    assert.equal(live.status, 201);
    const seen = await as(member).get('/announcements');
    assert.ok(seen.body.announcements.some((a) => a.title === 'Welcome week'));
    assert.ok(!seen.body.announcements.some((a) => a.title === 'Coming soon'));
    assert.equal((await as(admin).del(`/admin/announcements/${draft.body.announcement.id}`)).status, 204);
  });

  test('reply to a support request', async () => {
    await as(member).post('/support/tickets', { name: 'Plain', contact: 'plain@example.com', category: 'account', subject: 'Help please', message: 'I cannot change my photo.' });
    const list = await as(mod).get('/admin/tickets?status=open');
    const ticket = list.body.items.find((t) => t.subject === 'Help please');
    const res = await as(mod).post(`/admin/tickets/${ticket.id}/reply`, { reply: 'Try a smaller image.' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.ticket.status, 'answered');
    const mine = await as(member).get('/support/tickets');
    assert.equal(mine.body.tickets[0].reply, 'Try a smaller image.');
    assert.equal((await as(mod).post(`/admin/tickets/${ticket.id}/close`)).status, 204);
  });

  test('payment records and verification status', async () => {
    const { body } = await as(admin).get('/admin/payments?status=confirmed');
    assert.ok(body.total >= 4);
    assert.ok(body.items.every((p) => p.status === 'confirmed'));
    const verified = await as(admin).get('/admin/users?verified=email');
    assert.ok(verified.body.items.every((u) => u.emailVerified));
  });

  test('admin actions are in the audit log', async () => {
    const { body } = await as(admin).get('/admin/audit?pageSize=100');
    const actions = body.items.map((a) => a.action);
    for (const a of ['user.suspended', 'user.activated', 'user.warned', 'post.removed', 'post.restored', 'report.resolved', 'user.role_changed']) {
      assert.ok(actions.includes(a), `${a} missing from ${[...new Set(actions)].join()}`);
    }
    const filtered = await as(admin).get(`/admin/audit?actor=${mod.user.username}`);
    assert.ok(filtered.body.items.length > 0);
    assert.ok(filtered.body.items.every((a) => a.actor === mod.user.username));
  });
});
