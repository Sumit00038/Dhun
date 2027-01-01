import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import config from '../config/index.js';
import RefreshToken from '../models/RefreshToken.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';

const ACCESS_TOKEN_EXPIRES = config.jwt.expiresIn || '15m';
const REFRESH_TOKEN_DAYS = 30; // 30 days
const REFRESH_TOKEN_MS = REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000;

/**
 * Generate a short-lived Access Token (JWT)
 */
export const generateAccessToken = (user) => {
  const payload = {
    sub: user._id.toString(),
    role: user.role,
    tokenVersion: user.tokenVersion,
  };

  return jwt.sign(payload, config.jwt.secret, {
    expiresIn: ACCESS_TOKEN_EXPIRES,
    issuer: 'dhun-api',
    audience: 'dhun-client',
  });
};

/**
 * Generate a new Refresh Token and store its hash
 * Returns the raw token (only shown once)
 */
export const generateRefreshToken = async (user, meta = {}) => {
  const family = crypto.randomBytes(16).toString('hex'); // new family for new login

  const rawToken = await RefreshToken.createToken({
    userId: user._id,
    family,
    expiresInMs: REFRESH_TOKEN_MS,
    userAgent: meta.userAgent,
    ip: meta.ip,
  });

  return rawToken;
};

/**
 * Verify Access Token and return decoded payload
 */
export const verifyAccessToken = (token) => {
  try {
    return jwt.verify(token, config.jwt.secret, {
      issuer: 'dhun-api',
      audience: 'dhun-client',
    });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError('Access token expired', 401);
    }
    throw new AppError('Invalid access token', 401);
  }
};

/**
 * CORE: Refresh Token Rotation
 *
 * 1. Hash the incoming raw refresh token
 * 2. Find the matching document
 * 3. Security checks (expired, used, revoked, user still valid)
 * 4. If the token was ALREADY used → possible theft → revoke entire family
 * 5. Mark current token as used
 * 6. Issue brand-new Access + Refresh tokens (new family member)
 * 7. Return the new pair
 */
export const rotateRefreshToken = async (rawRefreshToken, meta = {}) => {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token is required', 400);
  }

  const tokenHash = RefreshToken.hashToken(rawRefreshToken);

  // Find the stored token
  const storedToken = await RefreshToken.findOne({ tokenHash }).populate('user');

  if (!storedToken) {
    throw new AppError('Invalid refresh token', 401);
  }

  // --- Security checks ---
  if (storedToken.isRevoked) {
    throw new AppError('Refresh token has been revoked', 401);
  }

  if (storedToken.expiresAt < new Date()) {
    throw new AppError('Refresh token expired', 401);
  }

  // CRITICAL: Token reuse detection
  // If this token was already marked as used, someone is replaying an old token
  // → Treat as compromise and revoke the entire family
  if (storedToken.isUsed) {
    console.warn(
      `[SECURITY] Refresh token reuse detected for user ${storedToken.user._id}. Revoking family ${storedToken.family}`
    );

    // Revoke all tokens in this family
    await RefreshToken.updateMany(
      { family: storedToken.family },
      { isRevoked: true }
    );

    // Optionally force user to re-login everywhere
    // await storedToken.user.invalidateAllTokens();

    throw new AppError(
      'Refresh token reuse detected. All sessions in this family have been revoked. Please log in again.',
      401
    );
  }

  // Check user still exists and is active
  const user = storedToken.user;
  if (!user || !user.isActive) {
    throw new AppError('User account is inactive or deleted', 401);
  }

  // Atomically claim the token. A read-then-save sequence allows two concurrent
  // refresh requests to both pass the unused check and mint valid sessions.
  const claimedToken = await RefreshToken.findOneAndUpdate(
    { _id: storedToken._id, isUsed: false, isRevoked: false, expiresAt: { $gt: new Date() } },
    { $set: { isUsed: true } },
    { new: true }
  );
  if (!claimedToken) {
    await RefreshToken.updateMany({ family: storedToken.family }, { $set: { isRevoked: true } });
    throw new AppError('Refresh token reuse detected. All sessions in this family have been revoked. Please log in again.', 401);
  }

  // Generate NEW access token
  const newAccessToken = generateAccessToken(user);

  // Generate NEW refresh token that belongs to the SAME family
  // (this keeps the rotation chain linked)
  const newRawRefreshToken = await RefreshToken.createToken({
    userId: user._id,
    family: storedToken.family, // same family
    expiresInMs: REFRESH_TOKEN_MS,
    userAgent: meta.userAgent,
    ip: meta.ip,
  });

  return {
    accessToken: newAccessToken,
    refreshToken: newRawRefreshToken,
    user: {
      id: user._id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      avatarUrl: user.avatarUrl,
    },
  };
};

/**
 * Revoke a single refresh token (logout from this device)
 */
export const revokeRefreshToken = async (rawRefreshToken) => {
  if (!rawRefreshToken) return;

  const tokenHash = RefreshToken.hashToken(rawRefreshToken);
  await RefreshToken.updateOne({ tokenHash }, { isRevoked: true });
};

/**
 * Revoke ALL refresh tokens for a user (logout everywhere / password change)
 */
export const revokeAllUserTokens = async (userId) => {
  await RefreshToken.updateMany({ user: userId }, { isRevoked: true });
  // Also bump tokenVersion so existing access tokens become invalid
  await User.findByIdAndUpdate(userId, { $inc: { tokenVersion: 1 } });
};

/**
 * Clean up expired / used tokens (can be run by a cron job)
 */
export const cleanupTokens = async () => {
  const result = await RefreshToken.deleteMany({
    $or: [
      { expiresAt: { $lt: new Date() } },
      { isUsed: true, updatedAt: { $lt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
    ],
  });
  return result.deletedCount;
};
