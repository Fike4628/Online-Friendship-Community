import { Router } from 'express';
import { memberController } from '../controllers/memberController.js';
import { requireAuth, requireStatus } from '../middleware/auth.js';

export const memberRoutes = Router();

memberRoutes.get('/suggested', requireAuth, requireStatus('active'), memberController.suggested);
