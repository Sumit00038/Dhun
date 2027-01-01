import { verifyAccessToken } from '../services/token.service.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';

/**
 * Protect routes – requires valid Access Token
 * Attaches `req.user` (lean user object)
 */
export const protect = async (req, res, next) => {
  try {
    let token;

    // 1. Extract token from Authorization header
    const authorization = req.headers.authorization;
    if (authorization) {
      const match = /^Bearer ([^\s]+)$/i.exec(authorization);
      if (!match) return next(new AppError('Invalid authorization header.', 401));
      token = match[1];
    }

    if (!token) {
      return next(new AppError('You are not logged in. Please log in to get access.', 401));
    }

    // 2. Verify token
    const decoded = verifyAccessToken(token);

    // 3. Check user still exists and is active
    const user = await User.findById(decoded.sub);
    if (!user || !user.isActive) {
      return next(new AppError('The user belonging to this token no longer exists.', 401));
    }

    // 4. Check tokenVersion (invalidates tokens after password change / force logout)
    if (decoded.tokenVersion !== undefined && decoded.tokenVersion !== user.tokenVersion) {
      return next(new AppError('Token is no longer valid. Please log in again.', 401));
    }

    // 5. Grant access
    req.user = {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      displayName: user.displayName,
    };

    next();
  } catch (err) {
    next(err);
  }
};

/**
 * Restrict to specific roles
 * Usage: restrictTo('admin'), restrictTo('artist', 'admin')
 */
export const restrictTo = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('You are not logged in', 401));
    }

    if (!roles.includes(req.user.role)) {
      return next(
        new AppError('You do not have permission to perform this action', 403)
      );
    }

    next();
  };
};

/**
 * Optional auth – attaches user if token is present, but does not fail if missing
 */
export const optionalAuth = async (req, res, next) => {
  try {
    if (req.headers.authorization) {
      const match = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization);
      if (!match) return next();
      const token = match[1];
      const decoded = verifyAccessToken(token);
      const user = await User.findById(decoded.sub);

      if (user && user.isActive && decoded.tokenVersion === user.tokenVersion) {
        req.user = {
          id: user._id.toString(),
          email: user.email,
          role: user.role,
          displayName: user.displayName,
        };
      }
    }
    next();
  } catch {
    // Ignore invalid tokens for optional auth
    next();
  }
};
