import { Router } from 'express';
import { paymentController } from '../controllers/paymentController.js';
import { requireAuth, requireStatus } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { paymentReferenceSchema, paymentSchema } from '../validators/schemas.js';

export const paymentRoutes = Router();

paymentRoutes.post('/membership', requireAuth, requireStatus('awaiting_payment', 'payment_pending'), validate(paymentSchema), paymentController.start);
paymentRoutes.get('/membership/latest', requireAuth, paymentController.latest);
paymentRoutes.get('/:reference', requireAuth, validate(paymentReferenceSchema, 'params'), paymentController.show);
