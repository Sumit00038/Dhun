import { Router } from 'express';
import { protect } from '../middleware/auth.middleware.js';
import { getPlaybackAccess, getRecentlyPlayed, listPlayableTracks, recordPlayback, streamTrack } from '../controllers/player.controller.js';

const router = Router();
router.get('/tracks', listPlayableTracks);
router.get('/tracks/:trackId/access', getPlaybackAccess);
router.get('/tracks/:trackId/stream', streamTrack);
router.post('/history', protect, recordPlayback);
router.get('/history/recent', protect, getRecentlyPlayed);
export default router;
