import * as admin from '../services/adminService.js';

const json = (fn, status = 200) => async (req, res) => {
  const result = await fn(req);
  if (result === undefined) res.status(204).end();
  else res.status(status).json(result);
};
const v = (req) => req.valid;
const staff = (req) => req.user;

export const adminApi = {
  overview: json((req) => admin.overview(staff(req))),

  users: json((req) => admin.listUsers(v(req).query)),
  user: json((req) => admin.getUser(staff(req), v(req).params.id)),
  suspend: json(async (req) => { await admin.suspendUser(staff(req), v(req).params.id, v(req).body.reason, req.ip); }),
  activate: json(async (req) => { await admin.activateUser(staff(req), v(req).params.id, req.ip); }),
  role: json(async (req) => { await admin.setRole(staff(req), v(req).params.id, v(req).body.role, req.ip); }),
  removePhoto: json(async (req) => { await admin.removeUserPhoto(staff(req), v(req).params.id, v(req).body.reason, req.ip); }),
  warn: json(async (req) => { await admin.warnUser(staff(req), v(req).params.id, v(req).body.message, req.ip); }),

  posts: json((req) => admin.listPosts(v(req).query)),
  removePost: json(async (req) => { await admin.removeContent(staff(req), 'post', v(req).params.id, v(req).body.reason, req.ip); }),
  restorePost: json(async (req) => { await admin.restorePost(staff(req), v(req).params.id, req.ip); }),
  removeComment: json(async (req) => { await admin.removeContent(staff(req), 'comment', v(req).params.id, v(req).body.reason, req.ip); }),
  groups: json((req) => admin.listGroups(v(req).query)),
  removeGroup: json(async (req) => { await admin.removeContent(staff(req), 'group', v(req).params.id, v(req).body.reason, req.ip); }),
  events: json((req) => admin.listEvents(v(req).query)),
  removeEvent: json(async (req) => { await admin.removeContent(staff(req), 'event', v(req).params.id, v(req).body.reason, req.ip); }),

  reports: json((req) => admin.listReports(v(req).query)),
  resolveReport: json((req) => admin.resolveReport(staff(req), v(req).params.id, v(req).body, req.ip)),

  payments: json((req) => admin.listPayments(v(req).query)),
  approvePayment: json((req) => admin.approvePayment(staff(req), v(req).params.reference, req.ip)),
  rejectPayment: json((req) => admin.rejectPayment(staff(req), v(req).params.reference, v(req).body.reason, req.ip)),
  audit: json((req) => admin.listAuditLogs(v(req).query)),

  createRule: json((req) => admin.createRule(staff(req), v(req).body, req.ip), 201),
  updateRule: json((req) => admin.updateRule(staff(req), v(req).params.id, v(req).body, req.ip)),
  deleteRule: json(async (req) => { await admin.deleteRule(staff(req), v(req).params.id, req.ip); }),

  announcements: json((req) => admin.listAnnouncements(v(req).query)),
  createAnnouncement: json((req) => admin.saveAnnouncement(staff(req), null, v(req).body, req.ip), 201),
  updateAnnouncement: json((req) => admin.saveAnnouncement(staff(req), v(req).params.id, v(req).body, req.ip)),
  deleteAnnouncement: json(async (req) => { await admin.deleteAnnouncement(staff(req), v(req).params.id, req.ip); }),

  tickets: json((req) => admin.listTickets(v(req).query)),
  replyTicket: json((req) => admin.replyTicket(staff(req), v(req).params.id, v(req).body.reply, req.ip)),
  closeTicket: json(async (req) => { await admin.closeTicket(staff(req), v(req).params.id, req.ip); }),
};
