import fs from 'node:fs/promises';
import path from 'node:path';
import { AUDIO_STORAGE_DIR } from '../middleware/audioUpload.js';
import mongoose from 'mongoose';
import ArtistProfile from '../models/ArtistProfile.js';
import ArtistSubmission from '../models/ArtistSubmission.js';
import PlaybackHistory from '../models/PlaybackHistory.js';
import Track from '../models/Track.js';
import AppError from '../utils/AppError.js';

const safeUrl = (value, fieldName) => {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string') throw new AppError(`${fieldName} must be a URL string.`, 400);
  let parsed;
  try { parsed = new URL(value); } catch { throw new AppError(`${fieldName} must be a valid URL.`, 400); }
  if (!['https:', 'http:'].includes(parsed.protocol)) throw new AppError(`${fieldName} must use HTTP or HTTPS.`, 400);
  return parsed.toString();
};

const getOrCreateProfile = async (user) => ArtistProfile.findOneAndUpdate(
  { user: user.id },
  { $setOnInsert: { user: user.id, artistName: user.displayName } },
  { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
).lean();

export const getArtistProfile = async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user);
    res.json({ success: true, data: profile });
  } catch (error) { next(error); }
};

export const updateArtistProfile = async (req, res, next) => {
  try {
    const updates = {};
    if (req.body.artistName !== undefined) {
      if (typeof req.body.artistName !== 'string' || req.body.artistName.trim().length < 2 || req.body.artistName.trim().length > 80) throw new AppError('Artist name must be between 2 and 80 characters.', 400);
      updates.artistName = req.body.artistName.trim();
    }
    if (req.body.bio !== undefined) {
      if (typeof req.body.bio !== 'string' || req.body.bio.length > 1000) throw new AppError('Bio cannot exceed 1000 characters.', 400);
      updates.bio = req.body.bio.trim();
    }
    for (const field of ['avatarUrl', 'coverUrl']) {
      if (req.body[field] !== undefined) updates[field] = safeUrl(req.body[field], field);
    }
    if (req.body.genres !== undefined) {
      if (!Array.isArray(req.body.genres) || req.body.genres.length > 12 || req.body.genres.some((genre) => typeof genre !== 'string' || !genre.trim() || genre.trim().length > 40)) throw new AppError('Provide up to 12 valid genres.', 400);
      updates.genres = [...new Set(req.body.genres.map((genre) => genre.trim()))];
    }
    if (req.body.socialLinks !== undefined) {
      if (!req.body.socialLinks || typeof req.body.socialLinks !== 'object' || Array.isArray(req.body.socialLinks)) throw new AppError('socialLinks must be an object.', 400);
      for (const key of ['website', 'instagram', 'youtube']) {
        if (req.body.socialLinks[key] !== undefined) updates[`socialLinks.${key}`] = safeUrl(req.body.socialLinks[key], `socialLinks.${key}`);
      }
    }
    await getOrCreateProfile(req.user);
    const profile = await ArtistProfile.findOneAndUpdate({ user: req.user.id }, { $set: updates }, { new: true, runValidators: true });
    res.json({ success: true, data: profile, message: 'Artist profile updated.' });
  } catch (error) { next(error); }
};

export const getArtistSubmissions = async (req, res, next) => {
  try {
    const submissions = await ArtistSubmission.find({ artist: req.user.id }).select('-audioStorageKey').sort({ createdAt: -1 }).limit(100).lean();
    res.json({ success: true, data: submissions });
  } catch (error) { next(error); }
};

export const createArtistSubmission = async (req, res, next) => {
  try {
    const { title, albumName = '', genre = '', artworkUrl = '', durationSeconds, releaseDate = null, rightsConfirmed, rightsNotes = '' } = req.body;
    if (!req.file) throw new AppError('Choose an audio file before submitting the release.', 400);
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 160) throw new AppError('Track title is required and must be 160 characters or fewer.', 400);
    if (typeof albumName !== 'string' || albumName.length > 120) throw new AppError('Album name cannot exceed 120 characters.', 400);
    if (typeof genre !== 'string' || genre.length > 40) throw new AppError('Genre cannot exceed 40 characters.', 400);
    const duration = Number(durationSeconds);
    if (!Number.isInteger(duration) || duration < 1 || duration > 3600) throw new AppError('Duration must be a whole number between 1 and 3600 seconds.', 400);
    const rightsAccepted = rightsConfirmed === true || rightsConfirmed === 'true';
    if (!rightsAccepted) throw new AppError('Confirm that you own or control the rights to this recording before submitting.', 400);
    if (typeof rightsNotes !== 'string' || rightsNotes.length > 1000) throw new AppError('Rights notes cannot exceed 1000 characters.', 400);
    let parsedReleaseDate = null;
    if (releaseDate) {
      parsedReleaseDate = new Date(releaseDate);
      if (Number.isNaN(parsedReleaseDate.getTime())) throw new AppError('Release date is invalid.', 400);
    }
    const submission = await ArtistSubmission.create({
      artist: req.user.id, title: title.trim(), albumName: albumName.trim(), genre: genre.trim(),
      artworkUrl: safeUrl(artworkUrl, 'artworkUrl'), durationSeconds: duration,
      releaseDate: parsedReleaseDate, rightsConfirmed: true, rightsNotes: rightsNotes.trim(),
      audioStorageKey: req.file.filename, audioMimeType: req.file.mimetype, audioFileSize: req.file.size,
    });
    const safeSubmission = submission.toObject();
    delete safeSubmission.audioStorageKey;
    res.status(201).json({ success: true, data: safeSubmission, message: 'Track details and audio uploaded for admin review.' });
  } catch (error) {
    if (req.file?.filename) await fs.unlink(path.join(AUDIO_STORAGE_DIR, path.basename(req.file.filename))).catch(() => {});
    next(error);
  }
};

export const getArtistDashboard = async (req, res, next) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user.id);
    const [profile, submissionCounts, trackCounts, playSummary, topTracks] = await Promise.all([
      getOrCreateProfile(req.user),
      ArtistSubmission.aggregate([
        { $match: { artist: userId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Track.aggregate([
        { $match: { artistOwner: userId } },
        { $group: {
          _id: null,
          total: { $sum: 1 },
          published: { $sum: { $cond: [{ $and: [{ $eq: ['$isPublished', true] }, { $eq: ['$rightsStatus', 'approved'] }] }, 1, 0] } },
        } },
      ]),
      PlaybackHistory.aggregate([
        { $lookup: { from: 'tracks', localField: 'track', foreignField: '_id', as: 'track' } },
        { $unwind: '$track' },
        { $match: { 'track.artistOwner': userId, 'track.isPublished': true, 'track.rightsStatus': 'approved' } },
        { $group: { _id: null, totalPlays: { $sum: 1 }, uniqueListeners: { $addToSet: '$user' }, recentPlays: { $sum: { $cond: [{ $gte: ['$playedAt', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)] }, 1, 0] } } } },
        { $project: { _id: 0, totalPlays: 1, uniqueListeners: { $size: '$uniqueListeners' }, recentPlays: 1 } },
      ]),
      PlaybackHistory.aggregate([
        { $lookup: { from: 'tracks', localField: 'track', foreignField: '_id', as: 'track' } },
        { $unwind: '$track' },
        { $match: { 'track.artistOwner': userId, 'track.isPublished': true, 'track.rightsStatus': 'approved' } },
        { $group: { _id: '$track._id', title: { $first: '$track.title' }, artistName: { $first: '$track.artistName' }, artworkUrl: { $first: '$track.artworkUrl' }, plays: { $sum: 1 } } },
        { $sort: { plays: -1 } }, { $limit: 5 },
      ]),
    ]);
    const statuses = { pending: 0, approved: 0, rejected: 0 };
    submissionCounts.forEach((item) => { statuses[item._id] = item.count; });
    res.json({ success: true, data: {
      profile,
      stats: {
        totalTracks: trackCounts[0]?.total || 0,
        publishedTracks: trackCounts[0]?.published || 0,
        pendingSubmissions: statuses.pending,
        totalPlays: playSummary[0]?.totalPlays || 0,
        uniqueListeners: playSummary[0]?.uniqueListeners || 0,
        playsLast30Days: playSummary[0]?.recentPlays || 0,
      },
      submissions: statuses,
      topTracks,
    } });
  } catch (error) { next(error); }
};
