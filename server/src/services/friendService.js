import { query, withTransaction } from '../config/db.js';
import { friendshipModel, memberCard, memberModel } from '../models/memberModel.js';
import { notify } from './notificationService.js';
import { AppError } from '../utils/AppError.js';

const memberNotFound = () => new AppError(404, 'This member could not be found.', { code: 'MEMBER_NOT_FOUND' });

async function target(viewer, userId) {
  if (userId === viewer.id) throw new AppError(422, "You can't send a friend request to yourself.", { code: 'SELF_FRIENDSHIP' });
  const row = await memberModel.findCard(viewer.id, userId);
  if (!row) throw memberNotFound();
  return row;
}

/** Send a request. If they already asked you, this accepts theirs instead. */
export async function sendRequest(viewer, userId) {
  await target(viewer, userId);
  const result = await withTransaction(async (tx) => {
    // Lock both accounts in id order so two crossing requests cannot both be created.
    await tx.query('SELECT id FROM users WHERE id = ANY($1) ORDER BY id FOR UPDATE', [[viewer.id, userId]]);
    const existing = await friendshipModel.between(viewer.id, userId, tx);
    if (existing?.status === 'accepted') throw new AppError(409, 'You are already friends.', { code: 'ALREADY_FRIENDS' });
    if (existing?.requester_id === viewer.id) throw new AppError(409, 'You already sent a friend request.', { code: 'REQUEST_ALREADY_SENT' });
    if (existing) {
      await friendshipModel.accept(existing.id, tx);
      await notify({ userId, type: 'friend_accepted', actorId: viewer.id, entityType: 'user', entityId: viewer.id }, tx);
      return 'friends';
    }
    const { rows } = await tx.query('SELECT friend_requests_from FROM user_settings WHERE user_id = $1', [userId]);
    if (rows[0]?.friend_requests_from === 'nobody') {
      throw new AppError(403, 'This member is not accepting friend requests.', { code: 'REQUESTS_CLOSED' });
    }
    await friendshipModel.create(viewer.id, userId, tx);
    await notify({ userId, type: 'friend_request', actorId: viewer.id, entityType: 'user', entityId: viewer.id }, tx);
    return 'request_sent';
  });
  return { friendship: result };
}

export async function acceptRequest(viewer, userId) {
  await withTransaction(async (tx) => {
    const row = await friendshipModel.between(viewer.id, userId, tx);
    if (!row || row.status !== 'pending' || row.addressee_id !== viewer.id) {
      throw new AppError(404, 'This friend request is no longer pending.', { code: 'REQUEST_NOT_FOUND' });
    }
    await friendshipModel.accept(row.id, tx);
    await notify({ userId, type: 'friend_accepted', actorId: viewer.id, entityType: 'user', entityId: viewer.id }, tx);
  });
  return { friendship: 'friends' };
}

/**
 * End a relationship: `declined` (their request to you), `cancelled` (your request)
 * or `removed` (an accepted friendship).
 */
export async function endFriendship(viewer, userId, kind) {
  await withTransaction(async (tx) => {
    const row = await friendshipModel.between(viewer.id, userId, tx);
    const matches = row && (
      (kind === 'declined' && row.status === 'pending' && row.addressee_id === viewer.id)
      || (kind === 'cancelled' && row.status === 'pending' && row.requester_id === viewer.id)
      || (kind === 'removed' && row.status === 'accepted'));
    if (!matches) {
      throw new AppError(404, kind === 'removed' ? 'You are not friends with this member.' : 'This friend request is no longer pending.', {
        code: kind === 'removed' ? 'NOT_FRIENDS' : 'REQUEST_NOT_FOUND',
      });
    }
    await friendshipModel.remove(row.id, tx);
  });
  return { friendship: 'none' };
}

export async function overview(viewer) {
  const [friends, incoming, outgoing, suggestions] = await Promise.all([
    memberModel.friends(viewer.id, viewer.id, { offset: 0, limit: 500 }),
    memberModel.requests(viewer.id, true),
    memberModel.requests(viewer.id, false),
    memberModel.suggestions(viewer.id, 8),
  ]);
  const card = (r) => memberCard(r, viewer.id);
  return {
    friends: friends.map(card),
    incoming: incoming.map((r) => ({ ...card(r), requestedAt: r.requested_at })),
    outgoing: outgoing.map((r) => ({ ...card(r), requestedAt: r.requested_at })),
    suggestions: suggestions.map(card),
  };
}

export const areFriends = async (a, b) => (await query('SELECT are_friends($1, $2) AS f', [a, b])).rows[0].f;
