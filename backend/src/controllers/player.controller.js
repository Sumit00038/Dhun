import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { promisify } from 'node:util';
import { AUDIO_STORAGE_DIR } from '../middleware/audioUpload.js';
const pump = promisify(pipeline);
import mongoose from 'mongoose';
import Track from '../models/Track.js';
import PlaybackHistory from '../models/PlaybackHistory.js';
import AppError from '../utils/AppError.js';

const publicTrackFields = 'title artistName albumName artworkUrl durationSeconds';

export const listPlayableTracks = async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const filter = { isPublished: true, rightsStatus: 'approved' };
    const [tracks, total] = await Promise.all([
      Track.find(filter).select(publicTrackFields).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Track.countDocuments(filter),
    ]);
    res.json({ success: true, data: tracks, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

export const getPlaybackAccess = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.trackId)) throw new AppError('Track not found.', 404);
    const track = await Track.findOne({ _id: req.params.trackId, isPublished: true, rightsStatus: 'approved' }).select('+streamUrl +streamUrlExpiresAt +audioStorageKey +audioMimeType +audioFileSize');
    if (!track) throw new AppError('Track is unavailable or not licensed for distribution.', 404);

    // The storage/provider integration must persist a short-lived HTTPS URL here.
    // Never put scraped or unlicensed Spotify/YouTube media URLs in streamUrl.
    let streamUrl = track.streamUrl;
    if (track.audioStorageKey) {
      streamUrl = `${req.protocol}://${req.get('host')}/api/player/tracks/${track.id}/stream`;
    } else {
      let parsed;
      try { parsed = new URL(track.streamUrl); } catch { throw new AppError('Playback source is not configured.', 503); }
      if (parsed.protocol !== 'https:') throw new AppError('Playback source must use HTTPS.', 503);
      if (!track.streamUrlExpiresAt || track.streamUrlExpiresAt <= new Date()) throw new AppError('Playback URL has expired. Request a fresh playback URL.', 410);
    }
    res.json({ success: true, data: {
      track: { id: track.id, title: track.title, artistName: track.artistName, durationSeconds: track.durationSeconds },
      streamUrl,
    }, expiresAt: track.streamUrlExpiresAt });
  } catch (error) { next(error); }
};

export const recordPlayback = async (req, res, next) => {
  try {
    const { trackId, positionSeconds = 0 } = req.body;
    if (!mongoose.isValidObjectId(trackId)) throw new AppError('A valid trackId is required.', 400);
    const trackExists = await Track.exists({ _id: trackId, isPublished: true, rightsStatus: 'approved' });
    if (!trackExists) throw new AppError('Track not found or not available.', 404);
    const position = Number(positionSeconds);
    if (!Number.isFinite(position) || position < 0) throw new AppError('positionSeconds must be a non-negative number.', 400);

    const entry = await PlaybackHistory.create({ user: req.user.id, track: trackId, positionSeconds: Math.floor(position) });
    res.status(201).json({ success: true, data: { id: entry.id, playedAt: entry.playedAt } });
  } catch (error) { next(error); }
};

export const getRecentlyPlayed = async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const history = await PlaybackHistory.find({ user: req.user.id })
      .sort({ playedAt: -1 }).limit(limit)
      .populate({ path: 'track', select: publicTrackFields, match: { isPublished: true, rightsStatus: 'approved' } })
      .lean();
    res.json({ success: true, data: history.filter((entry) => entry.track) });
  } catch (error) { next(error); }
};


export const streamTrack = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.trackId)) throw new AppError('Track not found.', 404);
    const track = await Track.findOne({ _id: req.params.trackId, isPublished: true, rightsStatus: 'approved' }).select('+audioStorageKey +audioMimeType +audioFileSize');
    if (!track?.audioStorageKey) throw new AppError('Audio file is unavailable.', 404);
    const safeName = path.basename(track.audioStorageKey);
    const filePath = path.resolve(AUDIO_STORAGE_DIR, safeName);
    if (!filePath.startsWith(`${AUDIO_STORAGE_DIR}${path.sep}`) || !fs.existsSync(filePath)) throw new AppError('Audio file is missing from storage.', 404);
    const stat = fs.statSync(filePath);
    const range = req.headers.range;
    res.setHeader('Content-Type', track.audioMimeType || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'private, no-store');
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) { res.status(416).end(); return; }
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
      if (start > end || start >= stat.size) { res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end(); return; }
      res.status(206).setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', end - start + 1);
      await pump(fs.createReadStream(filePath, { start, end }), res);
    } else {
      res.setHeader('Content-Length', stat.size);
      await pump(fs.createReadStream(filePath), res);
    }
  } catch (error) { if (!res.headersSent) next(error); else res.destroy(error); }
};
