import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  loginLimiter, otpSendAccountLimiter, otpSendIpLimiter, otpVerifyAccountLimiter, otpVerifyIpLimiter, registerLimiter, verifyLimiter,
} from '../middleware/rateLimit.js';
import {
  emailSendSchema, loginSchema, otpSchema, phoneSendSchema, registerSchema, usernameQuerySchema, verifySchema,
} from '../validators/schemas.js';

export const authRoutes = Router();

authRoutes.get('/username-available', validate(usernameQuerySchema, 'query'), authController.usernameAvailable);
authRoutes.post('/register', registerLimiter, validate(registerSchema), authController.register);
authRoutes.post('/login', loginLimiter, validate(loginSchema), authController.login);
authRoutes.get('/me', requireAuth, authController.me);

// Sign-up step: the code sent at registration.
authRoutes.post('/verify', verifyLimiter, requireAuth, otpVerifyAccountLimiter, validate(verifySchema), authController.verify);
authRoutes.post('/verify/resend', otpSendIpLimiter, requireAuth, otpSendAccountLimiter, authController.resend);

// Phone and email verification (any signed-in account).
const sending = [otpSendIpLimiter, requireAuth, otpSendAccountLimiter];
const checking = [otpVerifyIpLimiter, requireAuth, otpVerifyAccountLimiter, validate(otpSchema)];

authRoutes.get('/verification-status', requireAuth, authController.verificationStatus);
authRoutes.post('/phone/send-otp', ...sending, validate(phoneSendSchema), authController.phone.send);
authRoutes.post('/phone/resend-otp', ...sending, authController.phone.resend);
authRoutes.post('/phone/verify-otp', ...checking, authController.phone.verify);
authRoutes.post('/email/send-otp', ...sending, validate(emailSendSchema), authController.email.send);
authRoutes.post('/email/resend-otp', ...sending, authController.email.resend);
authRoutes.post('/email/verify-otp', ...checking, authController.email.verify);
