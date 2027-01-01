import {
  registerUser,
  loginUser,
  refreshTokens,
  logout,
  logoutAll,
  getMe,
} from '../services/auth.service.js';
import {
  registerSchema,
  loginSchema,
  refreshSchema,
} from '../validators/auth.validator.js';
import AppError from '../utils/AppError.js';

const getMeta = (req) => ({
  userAgent: req.headers['user-agent'],
  ip: req.ip || req.connection?.remoteAddress,
});

/**
 * POST /api/auth/register
 */
export const register = async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const result = await registerUser(data);

    res.status(201).json({
      success: true,
      message: 'Account created successfully',
      data: result,
    });
  } catch (err) {
    if (err.name === 'ZodError') {
      return next(new AppError(err.errors[0].message, 400));
    }
    next(err);
  }
};

/**
 * POST /api/auth/login
 */
export const login = async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const result = await loginUser(data, getMeta(req));

    res.status(200).json({
      success: true,
      message: 'Logged in successfully',
      data: result,
    });
  } catch (err) {
    if (err.name === 'ZodError') {
      return next(new AppError(err.errors[0].message, 400));
    }
    next(err);
  }
};

/**
 * POST /api/auth/refresh
 * This is the rotation endpoint
 */
export const refresh = async (req, res, next) => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);
    const result = await refreshTokens(refreshToken, getMeta(req));

    res.status(200).json({
      success: true,
      message: 'Tokens refreshed',
      data: result,
    });
  } catch (err) {
    if (err.name === 'ZodError') {
      return next(new AppError(err.errors[0].message, 400));
    }
    next(err);
  }
};

/**
 * POST /api/auth/logout
 * Body: { refreshToken }
 */
export const logoutHandler = async (req, res, next) => {
  try {
    const refreshToken = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : null;
    if (!refreshToken) throw new AppError('Refresh token is required.', 400);
    await logout(refreshToken);

    res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/auth/logout-all
 * Requires authentication
 */
export const logoutAllHandler = async (req, res, next) => {
  try {
    await logoutAll(req.user.id);

    res.status(200).json({
      success: true,
      message: 'Logged out from all devices',
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/auth/me
 * Requires authentication
 */
export const me = async (req, res, next) => {
  try {
    const user = await getMe(req.user.id);

    res.status(200).json({
      success: true,
      data: { user },
    });
  } catch (err) {
    next(err);
  }
};
