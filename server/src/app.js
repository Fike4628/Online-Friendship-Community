import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import { env } from './config/env.js';
import { router } from './routes/index.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { avatarsDir, postImagesDir } from './services/mediaService.js';

export const app = express();

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: env.clientUrl, credentials: true }));
app.set('trust proxy', env.isProduction ? 1 : false);
app.use(express.json({ limit: '1mb' }));
if (!env.isTest) app.use(morgan(env.isProduction ? 'combined' : 'dev'));

// Post images: re-encoded WebP files with random names (see services/mediaService.js).
// Cached privately by the member's browser only, never by shared caches.
app.use(
  '/api/uploads/posts',
  express.static(postImagesDir, {
    index: false,
    dotfiles: 'deny',
    setHeaders: (res) => {
      res.set('Cache-Control', 'private, max-age=604800, immutable');
      res.set('Content-Type', 'image/webp');
    },
  }),
);

// Profile photos: re-encoded WebP with random names; a new photo gets a new name.
app.use(
  '/api/uploads/avatars',
  express.static(avatarsDir, {
    index: false,
    dotfiles: 'deny',
    setHeaders: (res) => {
      res.set('Cache-Control', 'private, max-age=604800, immutable');
      res.set('Content-Type', 'image/webp');
    },
  }),
);

// API responses carry private account and payment data: never cache them (spec section 13).
app.set('etag', false);
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use('/api', router);
app.use(notFound);
app.use(errorHandler);
