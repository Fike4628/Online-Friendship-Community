import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const POSTS_DIR = path.join(env.uploadDir, 'posts');
const AVATARS_DIR = path.join(env.uploadDir, 'avatars');
const AVATAR_SIZE = 400;
const MAX_DIMENSION = 2048;
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);

sharp.cache(false);

/**
 * Decode an uploaded image, check it really is a JPG/PNG/WebP, apply its
 * orientation, scale it down and re-encode it as WebP. Re-encoding drops all
 * metadata (including GPS location) and anything that is not image data.
 */
export async function processPostImage(buffer) {
  let meta;
  try {
    meta = await sharp(buffer, { limitInputPixels: 40_000_000, failOn: 'error' }).metadata();
  } catch {
    meta = null;
  }
  if (!meta || !ALLOWED_FORMATS.has(meta.format)) {
    throw new AppError(422, 'One of the files is not a valid JPG, PNG or WebP image.', { code: 'INVALID_IMAGE', errors: { images: 'One of the files is not a valid image.' } });
  }
  const { data, info } = await sharp(buffer, { limitInputPixels: 40_000_000, failOn: 'error', animated: false })
    .rotate()
    .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, size: info.size };
}

/** Write processed images to disk under random names. Returns their records in upload order. */
export async function storePostImages(files) {
  const processed = [];
  for (const file of files) processed.push(await processPostImage(file.buffer)); // validate all before writing any
  await mkdir(POSTS_DIR, { recursive: true });
  const stored = [];
  try {
    for (const [position, img] of processed.entries()) {
      const storageKey = `${randomUUID()}.webp`;
      await writeFile(path.join(POSTS_DIR, storageKey), img.data, { flag: 'wx' });
      stored.push({ storageKey, mimeType: 'image/webp', width: img.width, height: img.height, size: img.size, position });
    }
  } catch (err) {
    await removePostImages(stored.map((s) => s.storageKey));
    throw err;
  }
  return stored;
}

export async function removePostImages(keys) {
  await Promise.all(keys.map((key) => rm(path.join(POSTS_DIR, path.basename(key)), { force: true })));
}

/**
 * Profile photo: same checks as post images, cropped to a centred square and re-encoded as WebP
 * (which drops metadata such as GPS location). Returns the random file name it was stored under.
 */
export async function storeAvatar(buffer) {
  let meta;
  try {
    meta = await sharp(buffer, { limitInputPixels: 40_000_000, failOn: 'error' }).metadata();
  } catch {
    meta = null;
  }
  if (!meta || !ALLOWED_FORMATS.has(meta.format)) {
    throw new AppError(422, 'Choose a JPG, PNG or WebP image.', { code: 'INVALID_IMAGE', errors: { photo: 'This file is not a valid image.' } });
  }
  const data = await sharp(buffer, { limitInputPixels: 40_000_000, failOn: 'error', animated: false })
    .rotate()
    .resize({ width: AVATAR_SIZE, height: AVATAR_SIZE, fit: 'cover', position: 'attention' })
    .webp({ quality: 85 })
    .toBuffer();
  await mkdir(AVATARS_DIR, { recursive: true });
  const key = `${randomUUID()}.webp`;
  await writeFile(path.join(AVATARS_DIR, key), data, { flag: 'wx' });
  return key;
}

export async function removeAvatar(key) {
  if (key) await rm(path.join(AVATARS_DIR, path.basename(key)), { force: true });
}


export const avatarsDir = AVATARS_DIR;
export const postImagesDir = POSTS_DIR;
export const mediaUrl = (storageKey) => `/api/uploads/posts/${storageKey}`;
