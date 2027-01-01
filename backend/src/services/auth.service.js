import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import {
  generateAccessToken,
  generateRefreshToken,
  rotateRefreshToken,
  revokeRefreshToken,
  revokeAllUserTokens,
} from './token.service.js';

/**
 * Register a new user
 */
export const registerUser = async ({ email, password, displayName, role = 'user' }) => {
  // Prevent privilege escalation – only allow 'user' or 'artist' on public register
  const allowedRoles = ['user', 'artist'];
  const safeRole = allowedRoles.includes(role) ? role : 'user';

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new AppError('Email already registered', 409);
  }

  const user = await User.create({
    email,
    password,
    displayName,
    role: safeRole,
  });

  const accessToken = generateAccessToken(user);
  const refreshToken = await generateRefreshToken(user);

  return {
    user: {
      id: user._id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      avatarUrl: user.avatarUrl,
    },
    accessToken,
    refreshToken,
  };
};

/**
 * Login
 */
export const loginUser = async ({ email, password }, meta = {}) => {
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

  if (!user || !(await user.comparePassword(password))) {
    throw new AppError('Invalid email or password', 401);
  }

  if (!user.isActive) {
    throw new AppError('Account is deactivated', 403);
  }

  const accessToken = generateAccessToken(user);
  const refreshToken = await generateRefreshToken(user, meta);

  return {
    user: {
      id: user._id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      avatarUrl: user.avatarUrl,
    },
    accessToken,
    refreshToken,
  };
};

/**
 * Refresh tokens (with rotation)
 */
export const refreshTokens = async (rawRefreshToken, meta = {}) => {
  return rotateRefreshToken(rawRefreshToken, meta);
};

/**
 * Logout (current device)
 */
export const logout = async (rawRefreshToken) => {
  await revokeRefreshToken(rawRefreshToken);
};

/**
 * Logout from all devices
 */
export const logoutAll = async (userId) => {
  await revokeAllUserTokens(userId);
};

/**
 * Get current user profile
 */
export const getMe = async (userId) => {
  const user = await User.findById(userId);
  if (!user || !user.isActive) {
    throw new AppError('User not found', 404);
  }

  return {
    id: user._id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt,
  };
};
