import mongoose from 'mongoose';

const artistProfileSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  artistName: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  bio: { type: String, trim: true, maxlength: 1000, default: '' },
  avatarUrl: { type: String, trim: true, maxlength: 2048, default: '' },
  coverUrl: { type: String, trim: true, maxlength: 2048, default: '' },
  genres: [{ type: String, trim: true, maxlength: 40 }],
  socialLinks: {
    website: { type: String, trim: true, maxlength: 2048, default: '' },
    instagram: { type: String, trim: true, maxlength: 2048, default: '' },
    youtube: { type: String, trim: true, maxlength: 2048, default: '' },
  },
  profileCompleted: { type: Boolean, default: false },
}, { timestamps: true });

export default mongoose.model('ArtistProfile', artistProfileSchema);
