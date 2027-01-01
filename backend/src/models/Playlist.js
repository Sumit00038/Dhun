import mongoose from 'mongoose';

const playlistSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 300, default: '' },
  visibility: { type: String, enum: ['private', 'public'], default: 'private', index: true },
  artworkUrl: { type: String, trim: true, default: '' },
  tracks: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Track' }],
}, { timestamps: true });

playlistSchema.index({ owner: 1, updatedAt: -1 });
playlistSchema.index({ visibility: 1, updatedAt: -1 });

export default mongoose.model('Playlist', playlistSchema);
