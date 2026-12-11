/**
 * Opaque pagination cursors. The timestamp is kept as PostgreSQL text so its
 * microseconds survive the round trip (a JS Date would drop them and repeat or skip rows).
 */
export const encodeCursor = (row) => (row ? Buffer.from(JSON.stringify([row.cursor_ts, row.id])).toString('base64url') : null);

// PostgreSQL's text form of timestamptz, e.g. 2026-12-10 08:40:01.123456+00
const PG_TIMESTAMPTZ = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{1,6})?[+-]\d{2}(:\d{2})?$/;

export function decodeCursor(value) {
  try {
    const [ts, id] = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (typeof ts !== 'string' || !PG_TIMESTAMPTZ.test(ts) || typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) return null;
    return { ts, id };
  } catch {
    return null;
  }
}
