import multer from 'multer';
import { AppError } from '../utils/AppError.js';

export const MAX_IMAGES = 4;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ACCEPTED = new Set(['image/jpeg', 'image/png', 'image/webp']);

// Files stay in memory (max 4 × 5 MB) until they are checked and re-encoded;
// nothing the client sent is written to disk as-is.
const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: MAX_IMAGES, fields: 5, fieldSize: 20_000, parts: MAX_IMAGES + 5 },
  fileFilter: (req, file, cb) => {
    if (!ACCEPTED.has(file.mimetype)) return cb(new AppError(422, 'Only JPG, PNG or WebP images can be uploaded.', { code: 'UNSUPPORTED_FILE', errors: { images: 'Only JPG, PNG or WebP images can be uploaded.' } }));
    cb(null, true);
  },
}).array('images', MAX_IMAGES);

const multerMessages = {
  LIMIT_FILE_SIZE: `Each image must be smaller than ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`,
  LIMIT_FILE_COUNT: `You can attach up to ${MAX_IMAGES} images.`,
  LIMIT_UNEXPECTED_FILE: `You can attach up to ${MAX_IMAGES} images.`,
};

/** Parses multipart/form-data with an `images` field; JSON bodies pass straight through. */
export function postImages(req, res, next) {
  if (!req.is('multipart/form-data')) return next();
  parser(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      const message = multerMessages[err.code] ?? 'The upload could not be processed.';
      return next(new AppError(err.code === 'LIMIT_FILE_SIZE' ? 413 : 422, message, { code: 'UPLOAD_REJECTED', errors: { images: message } }));
    }
    next(err);
  });
}

const avatarParser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 2, parts: 3 },
  fileFilter: (req, file, cb) => {
    if (!ACCEPTED.has(file.mimetype)) return cb(new AppError(422, 'Choose a JPG, PNG or WebP image.', { code: 'UNSUPPORTED_FILE', errors: { photo: 'Choose a JPG, PNG or WebP image.' } }));
    cb(null, true);
  },
}).single('photo');

/** One profile photo in the multipart field `photo`. */
export function avatarImage(req, res, next) {
  if (!req.is('multipart/form-data')) return next(new AppError(422, 'Choose a photo to upload.', { code: 'VALIDATION_FAILED', errors: { photo: 'Choose a photo to upload.' } }));
  avatarParser(req, res, (err) => {
    if (!err) {
      if (!req.file) return next(new AppError(422, 'Choose a photo to upload.', { code: 'VALIDATION_FAILED', errors: { photo: 'Choose a photo to upload.' } }));
      return next();
    }
    if (err instanceof multer.MulterError) {
      const message = err.code === 'LIMIT_FILE_SIZE' ? `The photo must be smaller than ${MAX_IMAGE_BYTES / 1024 / 1024} MB.` : 'The upload could not be processed.';
      return next(new AppError(err.code === 'LIMIT_FILE_SIZE' ? 413 : 422, message, { code: 'UPLOAD_REJECTED', errors: { photo: message } }));
    }
    next(err);
  });
}
