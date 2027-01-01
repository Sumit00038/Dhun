export const ROLES = {
  USER: 'user',
  ARTIST: 'artist',
  ADMIN: 'admin',
};

export const TRACK_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
};

export const API_BASE = import.meta?.env?.VITE_API_URL || 'http://localhost:5000/api';
