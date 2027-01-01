import mongoose from 'mongoose';
import crypto from 'crypto';

const refreshTokenSchema = new mongoose.Schema(
  {
    // Hashed token (never store the raw token)
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    // Unique identifier so we can track family of rotated tokens
    family: {
      type: String,
      required: true,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    // If this token has already been used for rotation
    isUsed: {
      type: Boolean,
      default: false,
    },
    // If the whole family was revoked because of reuse detection
    isRevoked: {
      type: Boolean,
      default: false,
    },
    // Optional metadata
    userAgent: String,
    ip: String,
  },
  {
    timestamps: true,
  }
);

// Automatically delete expired tokens (TTL index)
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

/**
 * Hash a raw refresh token before storing
 */
refreshTokenSchema.statics.hashToken = function (rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
};

/**
 * Create a new refresh token document
 */
refreshTokenSchema.statics.createToken = async function ({
  userId,
  family,
  expiresInMs,
  userAgent,
  ip,
}) {
  const rawToken = crypto.randomBytes(64).toString('hex');
  const tokenHash = this.hashToken(rawToken);

  const expiresAt = new Date(Date.now() + expiresInMs);

  await this.create({
    tokenHash,
    user: userId,
    family,
    expiresAt,
    userAgent,
    ip,
  });

  return rawToken; // return only the raw token once
};

const RefreshToken = mongoose.model('RefreshToken', refreshTokenSchema);
export default RefreshToken;
