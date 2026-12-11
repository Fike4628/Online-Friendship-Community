import * as friends from '../services/friendService.js';
import * as members from '../services/memberService.js';
import * as messages from '../services/messageService.js';
import * as groups from '../services/groupService.js';
import * as events from '../services/eventService.js';
import * as reports from '../services/reportService.js';
import * as settings from '../services/settingsService.js';
import * as community from '../services/communityService.js';
import * as posts from '../services/postService.js';
import { likePattern, toOffset } from '../utils/pagination.js';

/** Wrap a service call: (req) => result, sent as JSON (204 when there is nothing to send). */
const json = (fn, status = 200) => async (req, res) => {
  const result = await fn(req);
  if (result === undefined) res.status(204).end();
  else res.status(status).json(result);
};
const v = (req) => req.valid;
const listArgs = (q) => ({ ...q, q: q.q ? likePattern(q.q) : undefined, ...toOffset(q) });

export const profileApi = {
  me: json((req) => members.getProfile(req.user, req.user.username)),
  update: json((req) => members.updateProfile(req.user, v(req).body, req.ip)),
  show: json((req) => members.getProfile(req.user, v(req).params.username)),
  posts: json((req) => members.getMemberPosts(req.user, v(req).params.username, v(req).query)),
  friends: json((req) => members.getFriendsOf(req.user, v(req).params.username)),
};

export const friendApi = {
  overview: json((req) => friends.overview(req.user)),
  request: json((req) => friends.sendRequest(req.user, v(req).body.userId), 201),
  accept: json((req) => friends.acceptRequest(req.user, v(req).params.userId)),
  decline: json((req) => friends.endFriendship(req.user, v(req).params.userId, 'declined')),
  cancel: json((req) => friends.endFriendship(req.user, v(req).params.userId, 'cancelled')),
  remove: json((req) => friends.endFriendship(req.user, v(req).params.userId, 'removed')),
};

export const messageApi = {
  list: json((req) => messages.listConversations(req.user)),
  open: json((req) => messages.openConversation(req.user, v(req).body.userId)),
  show: json((req) => messages.getConversation(req.user, v(req).params.id)),
  messages: json((req) => messages.listMessages(req.user, v(req).params.id, v(req).query)),
  send: json((req) => messages.sendMessage(req.user, v(req).params.id, v(req).body.body), 201),
  read: json(async (req) => { await messages.markRead(req.user, v(req).params.id); }),
};

export const groupApi = {
  categories: json(() => ({ categories: groups.GROUP_CATEGORIES })),
  list: json((req) => groups.listGroups(req.user, listArgs(v(req).query))),
  create: json((req) => groups.createGroup(req.user, v(req).body, req.ip), 201),
  show: json((req) => groups.getGroup(req.user, v(req).params.id)),
  update: json((req) => groups.updateGroup(req.user, v(req).params.id, v(req).body)),
  remove: json((req) => groups.deleteGroup(req.user, v(req).params.id, req.ip)),
  join: json((req) => groups.joinGroup(req.user, v(req).params.id)),
  leave: json((req) => groups.leaveGroup(req.user, v(req).params.id)),
  members: json((req) => groups.listMembers(req.user, v(req).params.id, v(req).query.status)),
  approve: json(async (req) => { await groups.approveMember(req.user, v(req).params.id, v(req).params.userId); }),
  removeMember: json(async (req) => { await groups.removeMember(req.user, v(req).params.id, v(req).params.userId); }),
  setRole: json(async (req) => { await groups.setMemberRole(req.user, v(req).params.id, v(req).params.userId, v(req).body.role); }),
  posts: json((req) => groups.groupPosts(req.user, v(req).params.id, v(req).query)),
  createPost: json((req) => groups.createGroupPost(req.user, v(req).params.id, v(req).body, req.files ?? []).then((post) => ({ post })), 201),
};

export const eventApi = {
  list: json((req) => events.listEvents(req.user, listArgs(v(req).query))),
  create: json((req) => events.createEvent(req.user, v(req).body, req.ip), 201),
  show: json((req) => events.getEvent(req.user, v(req).params.id)),
  update: json((req) => events.updateEvent(req.user, v(req).params.id, v(req).body)),
  cancel: json((req) => events.cancelEvent(req.user, v(req).params.id, req.ip)),
  remove: json((req) => events.deleteEvent(req.user, v(req).params.id, req.ip)),
  join: json((req) => events.joinEvent(req.user, v(req).params.id)),
  leave: json((req) => events.leaveEvent(req.user, v(req).params.id)),
  attendees: json((req) => events.listAttendees(req.user, v(req).params.id)),
};

export const savedApi = {
  list: json((req) => posts.savedPosts(req.user, v(req).query)),
  save: json(async (req) => { await posts.savePost(req.user, v(req).params.postId); return { saved: true }; }),
  unsave: json(async (req) => { await posts.unsavePost(req.user, v(req).params.postId); return { saved: false }; }),
};

export const reportApi = { create: json((req) => reports.createReport(req.user, v(req).body), 201) };

export const discoverApi = {
  search: json((req) => community.search(req.user, v(req).query)),
  explore: json((req) => community.explore(req.user)),
  announcements: json(() => community.announcements()),
};

export const notificationApi = {
  list: json((req) => community.listNotifications(req.user, v(req).query)),
  counters: json((req) => community.counters(req.user)),
  read: json(async (req) => { await community.markNotificationRead(req.user, v(req).params.id); }),
  readAll: json(async (req) => { await community.markAllNotificationsRead(req.user); }),
};

export const settingsApi = {
  show: json((req) => settings.getSettings(req.user)),
  account: json((req) => settings.updateAccount(req.user, v(req).body, req.ip)),
  privacy: json((req) => settings.updatePrivacy(req.user, v(req).body, req.ip)),
  notifications: json((req) => settings.updateNotifications(req.user, v(req).body)),
  password: json((req) => settings.changePassword(req.user, v(req).body, req.ip)),
  signOutEverywhere: json((req) => settings.signOutEverywhere(req.user, req.ip)),
};

export const supportApi = {
  rules: json(() => community.communityRules()),
  createTicket: json((req) => community.createTicket(req.user, v(req).body), 201),
  myTickets: json((req) => community.myTickets(req.user)),
};
