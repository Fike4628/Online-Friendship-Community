import { Router } from 'express';
import { membershipPlan } from '../services/paymentService.js';
import { authRoutes } from './authRoutes.js';
import { paymentRoutes } from './paymentRoutes.js';
import { profileRoutes } from './profileRoutes.js';
import { commentRoutes, postRoutes } from './postRoutes.js';
import { memberRoutes } from './memberRoutes.js';
import { communityRoutes, settingsRoutes } from './communityRoutes.js';
import { adminRoutes } from './adminRoutes.js';

export const router = Router();

router.get('/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

router.get('/membership/plan', (req, res) => {
  res.json(membershipPlan());
});

router.use('/auth', authRoutes);
router.use('/payments', paymentRoutes);
router.use('/profile', profileRoutes);
router.use('/posts', postRoutes);
router.use('/comments', commentRoutes);
router.use('/members', memberRoutes);
router.use('/settings', settingsRoutes);
router.use('/admin', adminRoutes);
router.use(communityRoutes);
