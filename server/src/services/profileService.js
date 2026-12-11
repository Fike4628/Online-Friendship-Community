import { withTransaction } from '../config/db.js';
import { profileModel } from '../models/profileModel.js';
import { userModel } from '../models/userModel.js';
import { publicUser } from '../utils/serialize.js';
import { recordAudit } from '../models/auditModel.js';
import { removeAvatar, storeAvatar } from './mediaService.js';

export async function completeOnboarding(user, { bio, interests, privacy }) {
  const updated = await withTransaction(async (tx) => {
    await profileModel.upsert(user.id, { bio, interests, visibility: privacy }, tx);
    return userModel.markOnboarded(user.id, tx);
  });
  return publicUser(updated);
}

/** Replace the member's profile photo. The old file is deleted only after the new one is saved. */
export async function setAvatar(user, file, ip) {
  const key = await storeAvatar(file.buffer);
  let previous;
  try {
    previous = await withTransaction(async (tx) => {
      const { rows } = await tx.query('SELECT avatar_url FROM profiles WHERE user_id = $1 FOR UPDATE', [user.id]);
      await tx.query(
        `INSERT INTO profiles (user_id, avatar_url) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET avatar_url = EXCLUDED.avatar_url, updated_at = now()`,
        [user.id, key],
      );
      await recordAudit({ actorId: user.id, action: 'profile.photo_updated', resourceType: 'user', resourceId: user.id, ip }, tx);
      return rows[0]?.avatar_url ?? null;
    });
  } catch (err) {
    await removeAvatar(key);
    throw err;
  }
  await removeAvatar(previous);
  return { user: publicUser(await userModel.findById(user.id)) };
}

export async function deleteAvatar(user, ip) {
  const previous = await withTransaction(async (tx) => {
    const { rows } = await tx.query('SELECT avatar_url FROM profiles WHERE user_id = $1 FOR UPDATE', [user.id]);
    if (rows[0]?.avatar_url) {
      await tx.query('UPDATE profiles SET avatar_url = NULL, updated_at = now() WHERE user_id = $1', [user.id]);
      await recordAudit({ actorId: user.id, action: 'profile.photo_removed', resourceType: 'user', resourceId: user.id, ip }, tx);
    }
    return rows[0]?.avatar_url ?? null;
  });
  await removeAvatar(previous);
  return { user: publicUser(await userModel.findById(user.id)) };
}
