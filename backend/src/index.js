import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import config from './config/index.js';
import connectDB from './config/db.js';

import authRoutes from './routes/auth.routes.js';
import healthRoutes from './routes/health.routes.js';
import playerRoutes from './routes/player.routes.js';
import libraryRoutes from './routes/library.routes.js';
import artistRoutes from './routes/artist.routes.js';
import adminRoutes from './routes/admin.routes.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

const app = express();

// Security & parsing
app.use(helmet());
app.use(
  cors({
    origin: config.clientUrl,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(config.nodeEnv === 'development' ? 'dev' : 'combined'));

// Rate limiting – stricter on auth endpoints
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30, // tighter for login/register/refresh
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts. Try again later.' },
});

app.use('/api/', generalLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/refresh', authLimiter);

// Routes
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/player', playerRoutes);
app.use('/api/library', libraryRoutes);
app.use('/api/artist', artistRoutes);
app.use('/api/admin', adminRoutes);

// 404 + global error handler
app.use(notFound);
app.use(errorHandler);

// Start
const start = async () => {
  if (config.nodeEnv === 'production') {
    const weakSecrets = [config.jwt.secret, config.jwt.refreshSecret].some((secret) => !secret || secret.length < 32 || secret.includes('change-me') || secret.includes('change-this'));
    if (weakSecrets) throw new Error('Production requires unique JWT_SECRET and JWT_REFRESH_SECRET values of at least 32 characters.');
    if (!process.env.MONGODB_URI) throw new Error('Production requires MONGODB_URI.');
  }
  await connectDB();
  app.listen(config.port, () => {
    console.log(`\n🎵  Dhun API running on http://localhost:${config.port}`);
    console.log(`    Environment : ${config.nodeEnv}`);
    console.log(`    Auth        : Access + Refresh Token Rotation enabled\n`);
  });
};

start();
