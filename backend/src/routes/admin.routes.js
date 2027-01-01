import { Router } from 'express';
import { protect, restrictTo } from '../middleware/auth.middleware.js';
import { getAdminOverview, listAdminSubmissions, reviewAdminSubmission, listAdminUsers, setAdminUserActive } from '../controllers/admin.controller.js';

const router = Router();
router.use(protect, restrictTo('admin'));
router.get('/overview', getAdminOverview);
router.get('/submissions', listAdminSubmissions);
router.patch('/submissions/:submissionId/review', reviewAdminSubmission);
router.get('/users', listAdminUsers);
router.patch('/users/:userId/status', setAdminUserActive);
export default router;
