import { Router } from 'express';
import { protect, restrictTo } from '../middleware/auth.middleware.js';
import { createArtistSubmission, getArtistDashboard, getArtistProfile, getArtistSubmissions, updateArtistProfile } from '../controllers/artist.controller.js';
import { uploadAudio } from '../middleware/audioUpload.js';
import rateLimit from 'express-rate-limit';

const router = Router();
const uploadLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 12, standardHeaders: true, legacyHeaders: false });
router.use(protect, restrictTo('artist'));
router.get('/dashboard', getArtistDashboard);
router.get('/profile', getArtistProfile);
router.patch('/profile', updateArtistProfile);
router.get('/submissions', getArtistSubmissions);
router.post('/submissions', uploadLimiter, uploadAudio.single('audio'), createArtistSubmission);
export default router;
