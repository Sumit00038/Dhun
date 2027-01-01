import 'dotenv/config';
import mongoose from 'mongoose';
import User from './models/User.js';

const { MONGODB_URI, DHUN_ADMIN_EMAIL, DHUN_ADMIN_PASSWORD, DHUN_ADMIN_NAME = 'Dhun Administrator' } = process.env;
if (!MONGODB_URI || !DHUN_ADMIN_EMAIL || !DHUN_ADMIN_PASSWORD) {
  throw new Error('Set MONGODB_URI, DHUN_ADMIN_EMAIL and DHUN_ADMIN_PASSWORD before running the admin seed.');
}
if (DHUN_ADMIN_PASSWORD.length < 12) throw new Error('DHUN_ADMIN_PASSWORD must be at least 12 characters.');
await mongoose.connect(MONGODB_URI);
try {
  const email = DHUN_ADMIN_EMAIL.trim().toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== 'admin') throw new Error('That email already belongs to a non-admin account. Use a dedicated admin email.');
    console.log(`Admin account already exists: ${email}`);
  } else {
    await User.create({ email, password: DHUN_ADMIN_PASSWORD, displayName: DHUN_ADMIN_NAME, role: 'admin' });
    console.log(`Created admin account: ${email}`);
  }
} finally {
  await mongoose.disconnect();
}
