import { Router } from 'express';
import { profileController } from '../controllers/profileController.js';
import { requireAuth, requireStatus } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { avatarImage } from '../middleware/upload.js';
import { photoLimiter } from '../middleware/rateLimit.js';
import { onboardingSchema } from '../validators/schemas.js';

export const profileRoutes = Router();

profileRoutes.post('/onboarding', requireAuth, requireStatus('active'), validate(onboardingSchema), profileController.onboarding);
// Profile photo (multipart field "photo"). Also used during onboarding, which runs once the account is active.
profileRoutes.post('/avatar', requireAuth, requireStatus('active'), photoLimiter, avatarImage, profileController.uploadAvatar);
profileRoutes.delete('/avatar', requireAuth, requireStatus('active'), profileController.removeAvatar);
