import { Router } from 'express';
import { discoverApi, eventApi, friendApi, groupApi, messageApi, notificationApi, profileApi, reportApi, savedApi, settingsApi, supportApi } from '../controllers/communityController.js';
import { optionalAuth, requireAuth, requireStatus } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { postImages } from '../middleware/upload.js';
import { createLimiter, friendRequestLimiter, messageLimiter, postLimiter, reportLimiter, searchLimiter, ticketLimiter } from '../middleware/rateLimit.js';
import * as s from '../validators/schemas.js';

/*
 * Member features: active (verified and paid) accounts only.
 * Every service also checks the viewer's rights on the item itself.
 */
const member = [requireAuth, requireStatus('active')];
const body = (schema) => validate(schema);
const params = (schema) => validate(schema, 'params');
const query = (schema) => validate(schema, 'query');

export const communityRoutes = Router();

// Public
communityRoutes.get('/rules', supportApi.rules);
communityRoutes.post('/support/tickets', ticketLimiter, optionalAuth, body(s.ticketSchema), supportApi.createTicket);
// Any signed-in account (also before payment): their own support requests and settings
communityRoutes.get('/support/tickets', requireAuth, supportApi.myTickets);

// Routes registered through `m` require an active member (applied per route, so unknown paths still 404).
const m = Object.fromEntries(
  ['get', 'post', 'put', 'patch', 'delete'].map((verb) => [verb, (path, ...handlers) => communityRoutes[verb](path, ...member, ...handlers)]),
);

m.get('/profile', profileApi.me);
m.patch('/profile', body(s.profileUpdateSchema), profileApi.update);
m.get('/members/:username', params(s.usernameParams), profileApi.show);
m.get('/members/:username/posts', params(s.usernameParams), query(s.pageQuery), profileApi.posts);
m.get('/members/:username/friends', params(s.usernameParams), profileApi.friends);

m.get('/friends', friendApi.overview);
m.post('/friends/requests', friendRequestLimiter, body(s.friendRequestSchema), friendApi.request);
m.post('/friends/requests/:userId/accept', params(s.userIdParams), friendApi.accept);
m.post('/friends/requests/:userId/decline', params(s.userIdParams), friendApi.decline);
m.delete('/friends/requests/:userId', params(s.userIdParams), friendApi.cancel);
m.delete('/friends/:userId', params(s.userIdParams), friendApi.remove);

m.get('/conversations', messageApi.list);
m.post('/conversations', body(s.openConversationSchema), messageApi.open);
m.get('/conversations/:id', params(s.idParams), messageApi.show);
m.get('/conversations/:id/messages', params(s.idParams), query(s.pageQuery), messageApi.messages);
m.post('/conversations/:id/messages', messageLimiter, params(s.idParams), body(s.messageSchema), messageApi.send);
m.post('/conversations/:id/read', params(s.idParams), messageApi.read);

m.get('/groups/categories', groupApi.categories);
m.get('/groups', query(s.groupListQuery), groupApi.list);
m.post('/groups', createLimiter, body(s.groupSchema), groupApi.create);
m.get('/groups/:id', params(s.idParams), groupApi.show);
m.patch('/groups/:id', params(s.idParams), body(s.groupUpdateSchema), groupApi.update);
m.delete('/groups/:id', params(s.idParams), groupApi.remove);
m.post('/groups/:id/join', params(s.idParams), groupApi.join);
m.post('/groups/:id/leave', params(s.idParams), groupApi.leave);
m.get('/groups/:id/members', params(s.idParams), query(s.groupMembersQuery), groupApi.members);
m.post('/groups/:id/members/:userId/approve', params(s.groupMemberParams), groupApi.approve);
m.delete('/groups/:id/members/:userId', params(s.groupMemberParams), groupApi.removeMember);
m.put('/groups/:id/members/:userId/role', params(s.groupMemberParams), body(s.groupRoleSchema), groupApi.setRole);
m.get('/groups/:id/posts', params(s.idParams), query(s.pageQuery), groupApi.posts);
m.post('/groups/:id/posts', postLimiter, params(s.idParams), postImages, body(s.createPostSchema), groupApi.createPost);

m.get('/events', query(s.eventListQuery), eventApi.list);
m.post('/events', createLimiter, body(s.eventSchema), eventApi.create);
m.get('/events/:id', params(s.idParams), eventApi.show);
m.patch('/events/:id', params(s.idParams), body(s.eventUpdateSchema), eventApi.update);
m.post('/events/:id/cancel', params(s.idParams), eventApi.cancel);
m.delete('/events/:id', params(s.idParams), eventApi.remove);
m.post('/events/:id/join', params(s.idParams), eventApi.join);
m.delete('/events/:id/join', params(s.idParams), eventApi.leave);
m.get('/events/:id/attendees', params(s.idParams), eventApi.attendees);

m.get('/saved', query(s.offsetPage), savedApi.list);
m.put('/saved/:postId', params(s.postIdParams), savedApi.save);
m.delete('/saved/:postId', params(s.postIdParams), savedApi.unsave);

m.post('/reports', reportLimiter, body(s.reportSchema), reportApi.create);
m.get('/search', searchLimiter, query(s.searchQuery), discoverApi.search);
m.get('/explore', discoverApi.explore);
m.get('/announcements', discoverApi.announcements);

m.get('/notifications', query(s.offsetPage), notificationApi.list);
m.get('/notifications/counters', notificationApi.counters);
m.post('/notifications/read-all', notificationApi.readAll);
m.post('/notifications/:id/read', params(s.numericIdParams), notificationApi.read);


// Settings: any signed-in account may manage its own settings and password.
export const settingsRoutes = Router();
settingsRoutes.use(requireAuth);
settingsRoutes.get('/', settingsApi.show);
settingsRoutes.patch('/account', body(s.accountSchema), settingsApi.account);
settingsRoutes.patch('/privacy', body(s.privacySchema), settingsApi.privacy);
settingsRoutes.patch('/notifications', body(s.notificationSettingsSchema), settingsApi.notifications);
settingsRoutes.post('/password', body(s.passwordChangeSchema), settingsApi.password);
settingsRoutes.post('/sign-out-everywhere', settingsApi.signOutEverywhere);
