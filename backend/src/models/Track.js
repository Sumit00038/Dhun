import mongoose from 'mongoose';

const trackSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  artistName: { type: String, required: true, trim: true, maxlength: 120 },
  artistOwner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  albumName: { type: String, trim: true, default: '' },
  artworkUrl: { type: String, default: '' },
  durationSeconds: { type: Number, min: 1, required: true },
  // Local storage is for self-hosted development/small deployments. For scale, replace with private object storage + signed URLs.
  audioStorageKey: { type: String, default: null, select: false },
  audioMimeType: { type: String, default: null, select: false },
  audioFileSize: { type: Number, default: 0, select: false },
  // Optional provider-backed signed delivery URL.
  streamUrl: { type: String, default: null, select: false },
  streamUrlExpiresAt: { type: Date, default: null, select: false },
  rightsStatus: { type: String, enum: ['pending', 'approved', 'rejected', 'expired'], default: 'pending', index: true },
  distributionLicenseId: { type: mongoose.Schema.Types.ObjectId, ref: 'License', default: null },
  isPublished: { type: Boolean, default: false, index: true },
}, { timestamps: true });

trackSchema.index({ title: 'text', artistName: 'text', albumName: 'text' });

export default mongoose.model('Track', trackSchema);
