import { avatarUrl } from '../utils/serialize.js';
import { query, withTransaction } from '../config/db.js';
import { memberCard, FRIENDSHIP_STATE } from '../models/memberModel.js';
import { recordAudit } from '../models/auditModel.js';
import { notify } from './notificationService.js';
import { AppError } from '../utils/AppError.js';

const EVENT = `
  SELECT e.id, e.title, e.description, e.location, e.online_url, e.starts_at, e.ends_at, e.capacity, e.cancelled_at,
         e.created_by, e.created_at, c.full_name AS creator_full_name, c.username AS creator_username, (SELECT avatar_url FROM profiles WHERE user_id = c.id) AS creator_avatar,
         (SELECT count(*)::int FROM event_attendees a WHERE a.event_id = e.id) AS attendee_count,
         EXISTS (SELECT 1 FROM event_attendees a WHERE a.event_id = e.id AND a.user_id = $1) AS going
  FROM events e JOIN users c ON c.id = e.created_by
  WHERE e.deleted_at IS NULL`;

function toEvent(r, viewerId) {
  const organizer = r.created_by === viewerId;
  const ended = new Date(r.ends_at ?? r.starts_at) < new Date();
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    location: r.location,
    isOnline: Boolean(r.online_url),
    // The joining link is for attendees and the organiser only.
    onlineUrl: r.going || organizer ? r.online_url : null,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    capacity: r.capacity,
    attendeeCount: r.attendee_count,
    spotsLeft: r.capacity ? Math.max(r.capacity - r.attendee_count, 0) : null,
    going: r.going,
    isOrganizer: organizer,
    status: r.cancelled_at ? 'cancelled' : ended ? 'ended' : 'upcoming',
    organizer: { id: r.created_by, fullName: r.creator_full_name, username: r.creator_username, avatarUrl: avatarUrl(r.creator_avatar) },
    createdAt: r.created_at,
  };
}

const notFound = () => new AppError(404, 'This event could not be found.', { code: 'EVENT_NOT_FOUND' });

async function load(viewer, eventId, db = { query }, lock = false) {
  if (lock) await db.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [eventId]);
  const { rows } = await db.query(`${EVENT} AND e.id = $2`, [viewer.id, eventId]);
  if (!rows[0]) throw notFound();
  return rows[0];
}

function requireOrganizer(e, viewer) {
  if (e.created_by !== viewer.id) throw new AppError(403, 'Only the organiser can change this event.', { code: 'NOT_ORGANIZER' });
}

export async function listEvents(viewer, { scope, q, offset, limit }) {
  const params = [viewer.id, limit + 1, offset];
  const where = [];
  if (scope === 'upcoming') where.push('e.cancelled_at IS NULL AND COALESCE(e.ends_at, e.starts_at) >= now()');
  if (scope === 'past') where.push('COALESCE(e.ends_at, e.starts_at) < now()');
  if (scope === 'mine') where.push('e.created_by = $1');
  if (scope === 'going') where.push('EXISTS (SELECT 1 FROM event_attendees a WHERE a.event_id = e.id AND a.user_id = $1)');
  if (q) where.push(`(e.title ILIKE $${params.push(q)} ESCAPE '\\' OR e.description ILIKE $${params.length} ESCAPE '\\')`);
  const order = scope === 'past' ? 'e.starts_at DESC' : 'e.starts_at ASC';
  const { rows } = await query(`${EVENT} ${where.map((w) => `AND ${w}`).join(' ')} ORDER BY ${order}, e.id LIMIT $2 OFFSET $3`, params);
  return { events: rows.slice(0, limit).map((r) => toEvent(r, viewer.id)), hasMore: rows.length > limit };
}

export async function getEvent(viewer, eventId) {
  return { event: toEvent(await load(viewer, eventId), viewer.id) };
}

export async function createEvent(viewer, data, ip) {
  const { rows } = await query(
    `INSERT INTO events (title, description, location, online_url, starts_at, ends_at, capacity, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [data.title, data.description ?? '', data.location || null, data.onlineUrl || null, data.startsAt, data.endsAt ?? null, data.capacity ?? null, viewer.id],
  );
  await recordAudit({ actorId: viewer.id, action: 'event.created', resourceType: 'event', resourceId: rows[0].id, ip });
  return getEvent(viewer, rows[0].id);
}

export async function updateEvent(viewer, eventId, changes) {
  const e = await load(viewer, eventId);
  requireOrganizer(e, viewer);
  if (e.cancelled_at) throw new AppError(409, 'A cancelled event cannot be edited.', { code: 'EVENT_CANCELLED' });
  const next = {
    starts_at: changes.startsAt ?? e.starts_at,
    ends_at: changes.endsAt !== undefined ? changes.endsAt : e.ends_at,
    location: changes.location !== undefined ? changes.location || null : e.location,
    online_url: changes.onlineUrl !== undefined ? changes.onlineUrl || null : e.online_url,
  };
  if (next.ends_at && new Date(next.ends_at) <= new Date(next.starts_at)) {
    throw new AppError(422, 'The end must be after the start.', { code: 'VALIDATION_FAILED', errors: { endsAt: 'The end must be after the start.' } });
  }
  if (!next.location && !next.online_url) {
    throw new AppError(422, 'Add a location or an online link.', { code: 'VALIDATION_FAILED', errors: { location: 'Add a location or an online link.' } });
  }
  if (changes.capacity && changes.capacity < e.attendee_count) {
    throw new AppError(422, `${e.attendee_count} people are already going.`, { code: 'VALIDATION_FAILED', errors: { capacity: 'Lower than the number of people going.' } });
  }
  await query(
    `UPDATE events SET title = COALESCE($2, title), description = COALESCE($3, description), location = $4, online_url = $5,
       starts_at = $6, ends_at = $7, capacity = CASE WHEN $9 THEN $8 ELSE capacity END WHERE id = $1`,
    [eventId, changes.title ?? null, changes.description ?? null, next.location, next.online_url, next.starts_at, next.ends_at,
      changes.capacity ?? null, changes.capacity !== undefined],
  );
  return getEvent(viewer, eventId);
}

export async function cancelEvent(viewer, eventId, ip) {
  const e = await load(viewer, eventId);
  requireOrganizer(e, viewer);
  if (e.cancelled_at) return getEvent(viewer, eventId);
  await withTransaction(async (tx) => {
    await tx.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [eventId]);
    const { rows } = await tx.query('SELECT user_id FROM event_attendees WHERE event_id = $1', [eventId]);
    for (const a of rows) {
      await notify({ userId: a.user_id, type: 'event_cancelled', actorId: viewer.id, entityType: 'event', entityId: eventId, data: { title: e.title } }, tx);
    }
    await recordAudit({ actorId: viewer.id, action: 'event.cancelled', resourceType: 'event', resourceId: eventId, ip }, tx);
  });
  return getEvent(viewer, eventId);
}

export async function deleteEvent(viewer, eventId, ip) {
  const e = await load(viewer, eventId);
  requireOrganizer(e, viewer);
  await query('UPDATE events SET deleted_at = now(), deleted_by = $2 WHERE id = $1', [eventId, viewer.id]);
  await recordAudit({ actorId: viewer.id, action: 'event.deleted', resourceType: 'event', resourceId: eventId, ip });
}

export async function joinEvent(viewer, eventId) {
  await withTransaction(async (tx) => {
    // The row lock makes the capacity check and the insert atomic.
    const e = await load(viewer, eventId, tx, true);
    if (e.going) throw new AppError(409, "You're already going.", { code: 'ALREADY_GOING' });
    if (e.cancelled_at) throw new AppError(409, 'This event was cancelled.', { code: 'EVENT_CANCELLED' });
    if (new Date(e.ends_at ?? e.starts_at) < new Date()) throw new AppError(409, 'This event has already ended.', { code: 'EVENT_ENDED' });
    if (e.capacity && e.attendee_count >= e.capacity) throw new AppError(409, 'This event is full.', { code: 'EVENT_FULL' });
    await tx.query('INSERT INTO event_attendees (event_id, user_id) VALUES ($1, $2)', [eventId, viewer.id]);
    await notify({ userId: e.created_by, type: 'event_attendee', actorId: viewer.id, entityType: 'event', entityId: eventId, data: { title: e.title } }, tx);
  });
  return getEvent(viewer, eventId);
}

export async function leaveEvent(viewer, eventId) {
  await load(viewer, eventId);
  await query('DELETE FROM event_attendees WHERE event_id = $1 AND user_id = $2', [eventId, viewer.id]);
  return getEvent(viewer, eventId);
}

export async function listAttendees(viewer, eventId) {
  await load(viewer, eventId);
  const { rows } = await query(
    `SELECT u.id, u.full_name, u.username, p.avatar_url, p.bio, p.interests, p.visibility, ${FRIENDSHIP_STATE} AS friendship
     FROM event_attendees a JOIN users u ON u.id = a.user_id LEFT JOIN profiles p ON p.user_id = u.id
     WHERE a.event_id = $2 AND u.status = 'active' ORDER BY a.created_at LIMIT 500`,
    [viewer.id, eventId],
  );
  return { attendees: rows.map((r) => memberCard(r, viewer.id)) };
}
