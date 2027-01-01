import mongoose from 'mongoose';

const artistSubmissionSchema = new mongoose.Schema({
  artist: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  albumName: { type: String, trim: true, maxlength: 120, default: '' },
  genre: { type: String, trim: true, maxlength: 40, default: '' },
  artworkUrl: { type: String, trim: true, maxlength: 2048, default: '' },
  durationSeconds: { type: Number, required: true, min: 1, max: 3600 },
  releaseDate: { type: Date, default: null },
  rightsConfirmed: { type: Boolean, required: true, validate: { validator: (value) => value === true, message: 'You must confirm that you own or control the rights to this recording.' } },
  rightsNotes: { type: String, trim: true, maxlength: 1000, default: '' },
  audioStorageKey: { type: String, default: null },
  audioMimeType: { type: String, default: null },
  audioFileSize: { type: Number, default: 0 },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  reviewNotes: { type: String, trim: true, maxlength: 1000, default: '' },
  reviewedAt: { type: Date, default: null },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  track: { type: mongoose.Schema.Types.ObjectId, ref: 'Track', default: null },
}, { timestamps: true });

artistSubmissionSchema.index({ artist: 1, createdAt: -1 });
export default mongoose.model('ArtistSubmission', artistSubmissionSchema);
