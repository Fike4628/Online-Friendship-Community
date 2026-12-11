import { Router } from 'express';
import { adminApi as a } from '../controllers/adminController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import * as s from '../validators/schemas.js';

/*
 * Administration API. Permissions are enforced here on every request (the role is re-read
 * from the database by requireAuth), never only in the browser:
 *   staff (moderator or admin): overview, members (view, warn, remove photo), content, groups, events, reports, support
 *   admin only: suspend/activate, roles, payments, audit log, rules, announcements
 */
const staff = requireRole('admin', 'moderator');
const adminOnly = requireRole('admin');
const body = (schema) => validate(schema);
const params = (schema) => validate(schema, 'params');
const query = (schema) => validate(schema, 'query');

export const adminRoutes = Router();
adminRoutes.use(requireAuth, staff);

adminRoutes.get('/overview', a.overview);

adminRoutes.get('/users', query(s.adminUsersQuery), a.users);
adminRoutes.get('/users/:id', params(s.idParams), a.user);
adminRoutes.post('/users/:id/warn', params(s.idParams), body(s.warnSchema), a.warn);
adminRoutes.post('/users/:id/remove-photo', params(s.idParams), body(s.reasonSchema), a.removePhoto);
adminRoutes.post('/users/:id/suspend', adminOnly, params(s.idParams), body(s.reasonSchema), a.suspend);
adminRoutes.post('/users/:id/activate', adminOnly, params(s.idParams), a.activate);
adminRoutes.put('/users/:id/role', adminOnly, params(s.idParams), body(s.roleSchema), a.role);

adminRoutes.get('/posts', query(s.adminPostsQuery), a.posts);
adminRoutes.post('/posts/:id/remove', params(s.idParams), body(s.reasonSchema), a.removePost);
adminRoutes.post('/posts/:id/restore', params(s.idParams), a.restorePost);
adminRoutes.post('/comments/:id/remove', params(s.idParams), body(s.reasonSchema), a.removeComment);
adminRoutes.get('/groups', query(s.adminSearchQuery), a.groups);
adminRoutes.post('/groups/:id/remove', params(s.idParams), body(s.reasonSchema), a.removeGroup);
adminRoutes.get('/events', query(s.adminSearchQuery), a.events);
adminRoutes.post('/events/:id/remove', params(s.idParams), body(s.reasonSchema), a.removeEvent);

adminRoutes.get('/reports', query(s.adminReportsQuery), a.reports);
adminRoutes.post('/reports/:id/resolve', params(s.numericIdParams), body(s.resolveReportSchema), a.resolveReport);

adminRoutes.get('/tickets', query(s.adminTicketsQuery), a.tickets);
adminRoutes.post('/tickets/:id/reply', params(s.numericIdParams), body(s.ticketReplySchema), a.replyTicket);
adminRoutes.post('/tickets/:id/close', params(s.numericIdParams), a.closeTicket);

adminRoutes.get('/payments', adminOnly, query(s.adminPaymentsQuery), a.payments);
adminRoutes.post('/payments/:reference/approve', adminOnly, params(s.paymentReferenceSchema), a.approvePayment);
adminRoutes.post('/payments/:reference/reject', adminOnly, params(s.paymentReferenceSchema), body(s.reasonSchema), a.rejectPayment);
adminRoutes.get('/audit', adminOnly, query(s.adminAuditQuery), a.audit);

adminRoutes.post('/rules', adminOnly, body(s.ruleSchema), a.createRule);
adminRoutes.patch('/rules/:id', adminOnly, params(s.numericIdParams), body(s.ruleUpdateSchema), a.updateRule);
adminRoutes.delete('/rules/:id', adminOnly, params(s.numericIdParams), a.deleteRule);

adminRoutes.get('/announcements', adminOnly, query(s.offsetPage), a.announcements);
adminRoutes.post('/announcements', adminOnly, body(s.announcementSchema), a.createAnnouncement);
adminRoutes.patch('/announcements/:id', adminOnly, params(s.numericIdParams), body(s.announcementUpdateSchema), a.updateAnnouncement);
adminRoutes.delete('/announcements/:id', adminOnly, params(s.numericIdParams), a.deleteAnnouncement);
