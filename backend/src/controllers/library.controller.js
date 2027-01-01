import mongoose from 'mongoose';
import Playlist from '../models/Playlist.js';
import Favorite from '../models/Favorite.js';
import Track from '../models/Track.js';
import AppError from '../utils/AppError.js';

const trackFields = 'title artistName albumName artworkUrl durationSeconds';
const isId = (value) => mongoose.isValidObjectId(value);
const getTrackIds = (playlist) => playlist.tracks.map((track) => track._id?.toString?.() || track.toString());

async function requirePlayableTrack(trackId) {
  if (!isId(trackId)) throw new AppError('A valid trackId is required.', 400);
  const track = await Track.findOne({ _id: trackId, isPublished: true, rightsStatus: 'approved' }).select(trackFields).lean();
  if (!track) throw new AppError('Track not found or not available for playback.', 404);
  return track;
}

async function ownedPlaylist(playlistId, userId) {
  if (!isId(playlistId)) throw new AppError('Playlist not found.', 404);
  const playlist = await Playlist.findById(playlistId);
  if (!playlist) throw new AppError('Playlist not found.', 404);
  if (playlist.owner.toString() !== userId) throw new AppError('You do not have permission to modify this playlist.', 403);
  return playlist;
}

export const createPlaylist = async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
    const visibility = req.body.visibility || 'private';
    if (!name || name.length > 80) throw new AppError('Playlist name must be between 1 and 80 characters.', 400);
    if (description.length > 300) throw new AppError('Description cannot exceed 300 characters.', 400);
    if (!['private', 'public'].includes(visibility)) throw new AppError('Visibility must be private or public.', 400);
    const playlist = await Playlist.create({ owner: req.user.id, name, description, visibility });
    res.status(201).json({ success: true, data: playlist });
  } catch (error) { next(error); }
};

export const getMyPlaylists = async (req, res, next) => {
  try {
    const playlists = await Playlist.find({ owner: req.user.id })
      .select('name description visibility artworkUrl tracks createdAt updatedAt')
      .sort({ updatedAt: -1 }).lean();
    res.json({ success: true, data: playlists.map((item) => ({ ...item, trackCount: item.tracks.length, tracks: undefined })) });
  } catch (error) { next(error); }
};

export const getPublicPlaylists = async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const playlists = await Playlist.find({ visibility: 'public' })
      .select('name description artworkUrl owner tracks updatedAt')
      .populate('owner', 'displayName avatarUrl').sort({ updatedAt: -1 }).limit(limit).lean();
    res.json({ success: true, data: playlists.map((item) => ({ ...item, trackCount: item.tracks.length, tracks: undefined })) });
  } catch (error) { next(error); }
};

export const getPlaylist = async (req, res, next) => {
  try {
    if (!isId(req.params.playlistId)) throw new AppError('Playlist not found.', 404);
    const playlist = await Playlist.findById(req.params.playlistId)
      .populate('owner', 'displayName avatarUrl')
      .populate({ path: 'tracks', select: trackFields, match: { isPublished: true, rightsStatus: 'approved' } }).lean();
    if (!playlist) throw new AppError('Playlist not found.', 404);
    const isOwner = req.user?.id === playlist.owner?._id?.toString();
    if (playlist.visibility !== 'public' && !isOwner) throw new AppError('This playlist is private.', 403);
    res.json({ success: true, data: { ...playlist, tracks: playlist.tracks.filter(Boolean), isOwner } });
  } catch (error) { next(error); }
};

export const updatePlaylist = async (req, res, next) => {
  try {
    const playlist = await ownedPlaylist(req.params.playlistId, req.user.id);
    const updates = {};
    if (req.body.name !== undefined) {
      if (typeof req.body.name !== 'string' || !req.body.name.trim() || req.body.name.trim().length > 80) throw new AppError('Playlist name must be between 1 and 80 characters.', 400);
      updates.name = req.body.name.trim();
    }
    if (req.body.description !== undefined) {
      if (typeof req.body.description !== 'string' || req.body.description.trim().length > 300) throw new AppError('Description cannot exceed 300 characters.', 400);
      updates.description = req.body.description.trim();
    }
    if (req.body.visibility !== undefined) {
      if (!['private', 'public'].includes(req.body.visibility)) throw new AppError('Visibility must be private or public.', 400);
      updates.visibility = req.body.visibility;
    }
    if (req.body.artworkUrl !== undefined) {
      if (typeof req.body.artworkUrl !== 'string' || req.body.artworkUrl.length > 2048) throw new AppError('Invalid artwork URL.', 400);
      if (req.body.artworkUrl) {
        let parsed;
        try { parsed = new URL(req.body.artworkUrl); } catch { throw new AppError('Artwork URL must be a valid HTTPS URL.', 400); }
        if (parsed.protocol !== 'https:') throw new AppError('Artwork URL must use HTTPS.', 400);
      }
      updates.artworkUrl = req.body.artworkUrl;
    }
    Object.assign(playlist, updates);
    await playlist.save();
    res.json({ success: true, data: playlist });
  } catch (error) { next(error); }
};

export const deletePlaylist = async (req, res, next) => {
  try {
    const playlist = await ownedPlaylist(req.params.playlistId, req.user.id);
    await playlist.deleteOne();
    res.json({ success: true, message: 'Playlist deleted.' });
  } catch (error) { next(error); }
};

export const addTrackToPlaylist = async (req, res, next) => {
  try {
    const playlist = await ownedPlaylist(req.params.playlistId, req.user.id);
    await requirePlayableTrack(req.body.trackId);
    if (!playlist.tracks.some((id) => id.toString() === req.body.trackId)) {
      if (playlist.tracks.length >= 500) throw new AppError('A playlist can contain at most 500 tracks.', 400);
      playlist.tracks.push(req.body.trackId);
      await playlist.save();
    }
    res.status(200).json({ success: true, data: { playlistId: playlist.id, trackIds: getTrackIds(playlist) } });
  } catch (error) { next(error); }
};

export const removeTrackFromPlaylist = async (req, res, next) => {
  try {
    const playlist = await ownedPlaylist(req.params.playlistId, req.user.id);
    const { trackId } = req.params;
    if (!isId(trackId)) throw new AppError('Track not found.', 404);
    playlist.tracks = playlist.tracks.filter((id) => id.toString() !== trackId);
    await playlist.save();
    res.json({ success: true, data: { playlistId: playlist.id, trackIds: getTrackIds(playlist) } });
  } catch (error) { next(error); }
};

export const reorderPlaylistTracks = async (req, res, next) => {
  try {
    const playlist = await ownedPlaylist(req.params.playlistId, req.user.id);
    const { trackIds } = req.body;
    if (!Array.isArray(trackIds) || trackIds.some((id) => !isId(id))) throw new AppError('trackIds must be an array of valid track IDs.', 400);
    const current = getTrackIds(playlist);
    if (new Set(trackIds).size !== trackIds.length || trackIds.length !== current.length || trackIds.some((id) => !current.includes(id))) {
      throw new AppError('Reorder must contain every playlist track exactly once.', 400);
    }
    playlist.tracks = trackIds;
    await playlist.save();
    res.json({ success: true, data: { playlistId: playlist.id, trackIds } });
  } catch (error) { next(error); }
};

export const getFavorites = async (req, res, next) => {
  try {
    const favorites = await Favorite.find({ user: req.user.id }).sort({ createdAt: -1 })
      .populate({ path: 'track', select: trackFields, match: { isPublished: true, rightsStatus: 'approved' } }).lean();
    res.json({ success: true, data: favorites.filter((item) => item.track).map((item) => ({ ...item.track, favoriteId: item._id, favoritedAt: item.createdAt })) });
  } catch (error) { next(error); }
};

export const addFavorite = async (req, res, next) => {
  try {
    await requirePlayableTrack(req.body.trackId);
    await Favorite.updateOne({ user: req.user.id, track: req.body.trackId }, { $setOnInsert: { user: req.user.id, track: req.body.trackId } }, { upsert: true });
    res.status(200).json({ success: true, data: { trackId: req.body.trackId, isFavorite: true } });
  } catch (error) { next(error); }
};

export const removeFavorite = async (req, res, next) => {
  try {
    if (!isId(req.params.trackId)) throw new AppError('Track not found.', 404);
    await Favorite.deleteOne({ user: req.user.id, track: req.params.trackId });
    res.json({ success: true, data: { trackId: req.params.trackId, isFavorite: false } });
  } catch (error) { next(error); }
};

export const getFavoriteIds = async (req, res, next) => {
  try {
    const items = await Favorite.find({ user: req.user.id }).select('track -_id').lean();
    res.json({ success: true, data: items.map((item) => item.track.toString()) });
  } catch (error) { next(error); }
};
