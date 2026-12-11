import { request, upload } from './api';

export const qs = (params = {}) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
  return s ? `?${s}` : '';
};
const send = (method) => (token, path, body) => request(path, { method, token, body });
const post = send('POST');
const patch = send('PATCH');
const put = send('PUT');
const del = send('DELETE');
const enc = encodeURIComponent;

/** Everything a member does in the community. Each call is checked again by the server. */
export const community = {
  // Profiles
  myProfile: (token) => request('/profile', { token }),
  updateProfile: (token, changes) => patch(token, '/profile', changes),
  // Profile photo: multipart field "photo"; the server crops it to a square and re-encodes it.
  uploadAvatar: (token, file, onProgress) => {
    const fd = new FormData();
    fd.append('photo', file);
    return upload('/profile/avatar', fd, { token, onProgress });
  },
  removeAvatar: (token) => del(token, '/profile/avatar'),
  profile: (token, username) => request(`/members/${enc(username)}`, { token }),
  memberPosts: (token, username, cursor) => request(`/members/${enc(username)}/posts${qs({ cursor, limit: 10 })}`, { token }),
  memberFriends: (token, username) => request(`/members/${enc(username)}/friends`, { token }),

  // Friends
  friends: (token) => request('/friends', { token }),
  sendRequest: (token, userId) => post(token, '/friends/requests', { userId }),
  acceptRequest: (token, userId) => post(token, `/friends/requests/${userId}/accept`),
  declineRequest: (token, userId) => post(token, `/friends/requests/${userId}/decline`),
  cancelRequest: (token, userId) => del(token, `/friends/requests/${userId}`),
  unfriend: (token, userId) => del(token, `/friends/${userId}`),

  // Messages
  conversations: (token) => request('/conversations', { token }),
  openConversation: (token, userId) => post(token, '/conversations', { userId }),
  conversation: (token, id) => request(`/conversations/${id}`, { token }),
  messages: (token, id, cursor) => request(`/conversations/${id}/messages${qs({ cursor, limit: 30 })}`, { token }),
  sendMessage: (token, id, body) => post(token, `/conversations/${id}/messages`, { body }),
  markConversationRead: (token, id) => post(token, `/conversations/${id}/read`),

  // Groups
  groupCategories: (token) => request('/groups/categories', { token }),
  groups: (token, params) => request(`/groups${qs(params)}`, { token }),
  group: (token, id) => request(`/groups/${id}`, { token }),
  createGroup: (token, data) => post(token, '/groups', data),
  updateGroup: (token, id, data) => patch(token, `/groups/${id}`, data),
  deleteGroup: (token, id) => del(token, `/groups/${id}`),
  joinGroup: (token, id) => post(token, `/groups/${id}/join`),
  leaveGroup: (token, id) => post(token, `/groups/${id}/leave`),
  groupMembers: (token, id, status = 'active') => request(`/groups/${id}/members${qs({ status })}`, { token }),
  approveMember: (token, id, userId) => post(token, `/groups/${id}/members/${userId}/approve`),
  removeMember: (token, id, userId) => del(token, `/groups/${id}/members/${userId}`),
  setMemberRole: (token, id, userId, role) => put(token, `/groups/${id}/members/${userId}/role`, { role }),
  groupPosts: (token, id, cursor) => request(`/groups/${id}/posts${qs({ cursor, limit: 10 })}`, { token }),
  createGroupPost: (token, id, { body, images = [] }, onProgress) => {
    const fd = new FormData();
    fd.append('body', body);
    fd.append('visibility', 'public');
    images.forEach((file) => fd.append('images', file));
    return upload(`/groups/${id}/posts`, fd, { token, onProgress });
  },

  // Events
  events: (token, params) => request(`/events${qs(params)}`, { token }),
  event: (token, id) => request(`/events/${id}`, { token }),
  createEvent: (token, data) => post(token, '/events', data),
  updateEvent: (token, id, data) => patch(token, `/events/${id}`, data),
  cancelEvent: (token, id) => post(token, `/events/${id}/cancel`),
  deleteEvent: (token, id) => del(token, `/events/${id}`),
  joinEvent: (token, id) => post(token, `/events/${id}/join`),
  leaveEvent: (token, id) => del(token, `/events/${id}/join`),
  attendees: (token, id) => request(`/events/${id}/attendees`, { token }),

  // Saved posts, reports, discovery
  saved: (token, page = 1) => request(`/saved${qs({ page, pageSize: 10 })}`, { token }),
  save: (token, postId) => put(token, `/saved/${postId}`),
  unsave: (token, postId) => del(token, `/saved/${postId}`),
  report: (token, data) => post(token, '/reports', data),
  search: (token, q, type = 'all') => request(`/search${qs({ q, type })}`, { token }),
  explore: (token) => request('/explore', { token }),
  announcements: (token) => request('/announcements', { token }),

  // Notifications
  notifications: (token, page = 1) => request(`/notifications${qs({ page, pageSize: 20 })}`, { token }),
  counters: (token) => request('/notifications/counters', { token }),
  readNotification: (token, id) => post(token, `/notifications/${id}/read`),
  readAllNotifications: (token) => post(token, '/notifications/read-all'),

  // Settings (any signed-in account)
  settings: (token) => request('/settings', { token }),
  updateAccount: (token, data) => patch(token, '/settings/account', data),
  updatePrivacy: (token, data) => patch(token, '/settings/privacy', data),
  updateNotificationSettings: (token, data) => patch(token, '/settings/notifications', data),
  changePassword: (token, data) => post(token, '/settings/password', data),
  signOutEverywhere: (token) => post(token, '/settings/sign-out-everywhere'),
};

/** Public: rules, and support requests (signed in or not). */
export const support = {
  rules: () => request('/rules'),
  createTicket: (token, data) => request('/support/tickets', { method: 'POST', token: token ?? undefined, body: data }),
  myTickets: (token) => request('/support/tickets', { token }),
};

/** Administration. The server enforces who may call what; the UI only hides what a role can't use. */
export const admin = {
  overview: (token) => request('/admin/overview', { token }),
  users: (token, params) => request(`/admin/users${qs(params)}`, { token }),
  user: (token, id) => request(`/admin/users/${id}`, { token }),
  warn: (token, id, message) => post(token, `/admin/users/${id}/warn`, { message }),
  removePhoto: (token, id, reason) => post(token, `/admin/users/${id}/remove-photo`, { reason }),
  suspend: (token, id, reason) => post(token, `/admin/users/${id}/suspend`, { reason }),
  activate: (token, id) => post(token, `/admin/users/${id}/activate`),
  setRole: (token, id, role) => put(token, `/admin/users/${id}/role`, { role }),
  posts: (token, params) => request(`/admin/posts${qs(params)}`, { token }),
  removePost: (token, id, reason) => post(token, `/admin/posts/${id}/remove`, { reason }),
  restorePost: (token, id) => post(token, `/admin/posts/${id}/restore`),
  groups: (token, params) => request(`/admin/groups${qs(params)}`, { token }),
  removeGroup: (token, id, reason) => post(token, `/admin/groups/${id}/remove`, { reason }),
  events: (token, params) => request(`/admin/events${qs(params)}`, { token }),
  removeEvent: (token, id, reason) => post(token, `/admin/events/${id}/remove`, { reason }),
  reports: (token, params) => request(`/admin/reports${qs(params)}`, { token }),
  resolveReport: (token, id, data) => post(token, `/admin/reports/${id}/resolve`, data),
  tickets: (token, params) => request(`/admin/tickets${qs(params)}`, { token }),
  replyTicket: (token, id, reply) => post(token, `/admin/tickets/${id}/reply`, { reply }),
  closeTicket: (token, id) => post(token, `/admin/tickets/${id}/close`),
  payments: (token, params) => request(`/admin/payments${qs(params)}`, { token }),
  approvePayment: (token, reference) => request(`/admin/payments/${encodeURIComponent(reference)}/approve`, { method: 'POST', token }),
  rejectPayment: (token, reference, reason) => request(`/admin/payments/${encodeURIComponent(reference)}/reject`, { method: 'POST', token, body: { reason } }),
  audit: (token, params) => request(`/admin/audit${qs(params)}`, { token }),
  createRule: (token, data) => post(token, '/admin/rules', data),
  updateRule: (token, id, data) => patch(token, `/admin/rules/${id}`, data),
  deleteRule: (token, id) => del(token, `/admin/rules/${id}`),
  announcements: (token, page = 1) => request(`/admin/announcements${qs({ page, pageSize: 20 })}`, { token }),
  createAnnouncement: (token, data) => post(token, '/admin/announcements', data),
  updateAnnouncement: (token, id, data) => patch(token, `/admin/announcements/${id}`, data),
  deleteAnnouncement: (token, id) => del(token, `/admin/announcements/${id}`),
};
