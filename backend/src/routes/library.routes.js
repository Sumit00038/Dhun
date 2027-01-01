import { Router } from 'express';
import { optionalAuth, protect } from '../middleware/auth.middleware.js';
import {
  addFavorite, addTrackToPlaylist, createPlaylist, deletePlaylist, getFavoriteIds,
  getFavorites, getMyPlaylists, getPlaylist, getPublicPlaylists, removeFavorite,
  removeTrackFromPlaylist, reorderPlaylistTracks, updatePlaylist,
} from '../controllers/library.controller.js';

const router = Router();
router.get('/playlists/public', getPublicPlaylists);
router.get('/playlists/mine', protect, getMyPlaylists);
router.post('/playlists', protect, createPlaylist);
router.get('/playlists/:playlistId', optionalAuth, getPlaylist);
router.patch('/playlists/:playlistId', protect, updatePlaylist);
router.delete('/playlists/:playlistId', protect, deletePlaylist);
router.post('/playlists/:playlistId/tracks', protect, addTrackToPlaylist);
router.delete('/playlists/:playlistId/tracks/:trackId', protect, removeTrackFromPlaylist);
router.put('/playlists/:playlistId/tracks/order', protect, reorderPlaylistTracks);
router.get('/favorites', protect, getFavorites);
router.get('/favorites/ids', protect, getFavoriteIds);
router.post('/favorites', protect, addFavorite);
router.delete('/favorites/:trackId', protect, removeFavorite);
export default router;
