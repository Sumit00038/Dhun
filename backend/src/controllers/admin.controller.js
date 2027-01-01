import mongoose from 'mongoose';
import User from '../models/User.js';
import Track from '../models/Track.js';
import ArtistSubmission from '../models/ArtistSubmission.js';
import PlaybackHistory from '../models/PlaybackHistory.js';
import AppError from '../utils/AppError.js';

const parsePage = (value, fallback, max = 100) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, max) : fallback;
};

export const getAdminOverview = async (req, res, next) => {
  try {
    const [users, artists, tracks, submissions, plays] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'artist' }),
      Track.countDocuments({ isPublished: true, rightsStatus: 'approved' }),
      ArtistSubmission.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      PlaybackHistory.countDocuments(),
    ]);
    const submissionStats = { pending: 0, approved: 0, rejected: 0 };
    submissions.forEach(({ _id, count }) => { submissionStats[_id] = count; });
    res.json({ success: true, data: { users, artists, publishedTracks: tracks, totalPlays: plays, submissions: submissionStats } });
  } catch (error) { next(error); }
};

export const listAdminSubmissions = async (req, res, next) => {
  try {
    const page = parsePage(req.query.page, 1, 100000);
    const limit = parsePage(req.query.limit, 20, 100);
    const filter = {};
    if (req.query.status && ['pending', 'approved', 'rejected'].includes(req.query.status)) filter.status = req.query.status;
    else if (req.query.status) throw new AppError('Invalid submission status filter.', 400);
    const [items, total] = await Promise.all([
      ArtistSubmission.find(filter).select('-audioStorageKey').populate('artist', 'displayName email isActive').populate('reviewedBy', 'displayName email').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      ArtistSubmission.countDocuments(filter),
    ]);
    res.json({ success: true, data: items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

export const reviewAdminSubmission = async (req, res, next) => {
  try {
    const { status, reviewNotes = '' } = req.body;
    if (!['approved', 'rejected'].includes(status)) throw new AppError('Review status must be approved or rejected.', 400);
    if (typeof reviewNotes !== 'string' || reviewNotes.trim().length > 1000) throw new AppError('Review notes must be 1000 characters or fewer.', 400);
    if (status === 'rejected' && !reviewNotes.trim()) throw new AppError('Add a reason when rejecting a submission.', 400);
    if (!mongoose.isValidObjectId(req.params.submissionId)) throw new AppError('Invalid submission ID.', 400);

    if (status === 'approved') {
      const pendingSubmission = await ArtistSubmission.findById(req.params.submissionId).select('audioStorageKey');
      if (!pendingSubmission) throw new AppError('Submission not found.', 404);
      if (!pendingSubmission.audioStorageKey) throw new AppError('This release has no uploaded audio file and cannot be published.', 409);
    }
    const submission = await ArtistSubmission.findOneAndUpdate(
      { _id: req.params.submissionId, status: 'pending' },
      { $set: { status, reviewNotes: reviewNotes.trim(), reviewedAt: new Date(), reviewedBy: req.user.id } },
      { new: true, runValidators: true }
    ).populate('artist', 'displayName email').populate('reviewedBy', 'displayName email');
    if (!submission) {
      const exists = await ArtistSubmission.exists({ _id: req.params.submissionId });
      if (!exists) throw new AppError('Submission not found.', 404);
      throw new AppError('This submission has already been reviewed. Refresh the queue before making another decision.', 409);
    }
    let publishedTrack = null;
    if (status === 'approved') {
      if (!submission.audioStorageKey) throw new AppError('This release has no uploaded audio file and cannot be published.', 409);
      try {
        publishedTrack = await Track.create({
          title: submission.title,
          artistName: submission.artist?.displayName || 'Dhun Artist',
          artistOwner: submission.artist?._id || submission.artist,
          albumName: submission.albumName,
          artworkUrl: submission.artworkUrl,
          durationSeconds: submission.durationSeconds,
          audioStorageKey: submission.audioStorageKey,
          audioMimeType: submission.audioMimeType,
          audioFileSize: submission.audioFileSize,
          rightsStatus: 'approved',
          isPublished: true,
        });
        await ArtistSubmission.updateOne({ _id: submission._id }, { $set: { track: publishedTrack._id } });
        submission.track = publishedTrack._id;
      } catch (publishError) {
        if (publishedTrack?._id) await Track.deleteOne({ _id: publishedTrack._id }).catch(() => {});
        await ArtistSubmission.updateOne({ _id: submission._id, status: 'approved' }, { $set: { status: 'pending', reviewNotes: '', reviewedAt: null, reviewedBy: null } });
        throw publishError;
      }
    }
    res.json({ success: true, data: submission, message: status === 'approved'
      ? 'Release approved and published to the Dhun catalogue. Rights were declared by the artist and remain subject to your review policy.'
      : 'Submission rejected and feedback saved.' });
  } catch (error) { next(error); }
};

export const listAdminUsers = async (req, res, next) => {
  try {
    const page = parsePage(req.query.page, 1, 100000);
    const limit = parsePage(req.query.limit, 20, 100);
    const filter = {};
    if (req.query.role) {
      if (!['user', 'artist', 'admin'].includes(req.query.role)) throw new AppError('Invalid role filter.', 400);
      filter.role = req.query.role;
    }
    if (req.query.search) {
      const search = String(req.query.search).trim().slice(0, 80);
      if (search) filter.$or = [
        { displayName: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
        { email: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
      ];
    }
    const [items, total] = await Promise.all([
      User.find(filter).select('displayName email role isActive createdAt').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    res.json({ success: true, data: items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

export const setAdminUserActive = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) throw new AppError('Invalid user ID.', 400);
    if (req.params.userId === req.user.id) throw new AppError('You cannot deactivate your own admin account.', 400);
    if (typeof req.body.isActive !== 'boolean') throw new AppError('isActive must be true or false.', 400);
    const user = await User.findByIdAndUpdate(req.params.userId, { $set: { isActive: req.body.isActive }, $inc: { tokenVersion: 1 } }, { new: true, runValidators: true }).select('displayName email role isActive createdAt').lean();
    if (!user) throw new AppError('User not found.', 404);
    res.json({ success: true, data: user, message: user.isActive ? 'Account reactivated. The user must sign in again.' : 'Account deactivated and existing tokens invalidated.' });
  } catch (error) { next(error); }
};
