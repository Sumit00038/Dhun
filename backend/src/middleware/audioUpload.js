import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import AppError from '../utils/AppError.js';

export const AUDIO_STORAGE_DIR = path.resolve(process.cwd(), 'storage', 'audio');
fs.mkdirSync(AUDIO_STORAGE_DIR, { recursive: true });
const allowedTypes = new Set(['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/flac', 'audio/webm']);
const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, AUDIO_STORAGE_DIR),
  filename: (_req, file, callback) => {
    const ext = path.extname(file.originalname).toLowerCase().slice(0, 8);
    callback(null, `${crypto.randomUUID()}${ext}`);
  },
});
export const uploadAudio = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!allowedTypes.has(file.mimetype)) return callback(new AppError('Unsupported audio type. Use MP3, WAV, M4A, AAC, OGG, FLAC or WebM.', 415));
    callback(null, true);
  },
});
