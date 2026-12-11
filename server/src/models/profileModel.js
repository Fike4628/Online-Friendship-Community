import { query } from '../config/db.js';

export const profileModel = {
  async upsert(userId, { bio, interests, visibility }, db = { query }) {
    const { rows } = await db.query(
      `INSERT INTO profiles (user_id, bio, interests, visibility) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE SET bio = EXCLUDED.bio, interests = EXCLUDED.interests, visibility = EXCLUDED.visibility
       RETURNING user_id, bio, interests, visibility`,
      [userId, bio || null, interests, visibility],
    );
    return rows[0];
  },
};

/** Partial update of the profile fields given (a missing profile row is created). */
profileModel.update = async (userId, { bio, location, occupation, interests, visibility }, db = { query }) => {
  await db.query(
    `INSERT INTO profiles (user_id, bio, location, occupation, interests, visibility)
     VALUES ($1, $2, $3, $4, COALESCE($5::text[], '{}'), COALESCE($6::profile_visibility, 'friends'))
     ON CONFLICT (user_id) DO UPDATE SET
       bio = CASE WHEN $7 THEN EXCLUDED.bio ELSE profiles.bio END,
       location = CASE WHEN $8 THEN EXCLUDED.location ELSE profiles.location END,
       occupation = CASE WHEN $9 THEN EXCLUDED.occupation ELSE profiles.occupation END,
       interests = COALESCE($5::text[], profiles.interests),
       visibility = COALESCE($6::profile_visibility, profiles.visibility),
       updated_at = now()`,
    [userId, bio || null, location || null, occupation || null, interests ?? null, visibility ?? null,
      bio !== undefined, location !== undefined, occupation !== undefined],
  );
};
