import { Router } from 'express';
import {
  register,
  login,
  refresh,
  logoutHandler,
  logoutAllHandler,
  me,
} from '../controllers/auth.controller.js';
import { protect } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes
router.post('/register', register);
router.post('/login', login);
router.post('/refresh', refresh);          // ← Token Rotation endpoint
router.post('/logout', logoutHandler);     // current device

// Protected routes
router.get('/me', protect, me);
router.post('/logout-all', protect, logoutAllHandler);

export default router;
