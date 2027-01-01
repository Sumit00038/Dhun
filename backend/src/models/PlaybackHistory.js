import mongoose from 'mongoose';

const playbackHistorySchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  track: { type: mongoose.Schema.Types.ObjectId, ref: 'Track', required: true },
  playedAt: { type: Date, default: Date.now, index: true },
  positionSeconds: { type: Number, min: 0, default: 0 },
}, { timestamps: true });

playbackHistorySchema.index({ user: 1, playedAt: -1 });
export default mongoose.model('PlaybackHistory', playbackHistorySchema);
