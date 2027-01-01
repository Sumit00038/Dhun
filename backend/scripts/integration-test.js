import 'dotenv/config';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
import User from '../src/models/User.js';
import RefreshToken from '../src/models/RefreshToken.js';
import ArtistSubmission from '../src/models/ArtistSubmission.js';
import Track from '../src/models/Track.js';

const base = process.env.DHUN_BASE_URL || 'http://127.0.0.1:5000';
const adminEmail = process.env.DHUN_ADMIN_EMAIL;
const adminPassword = process.env.DHUN_ADMIN_PASSWORD;
if (!process.env.MONGODB_URI || !adminEmail || !adminPassword) throw new Error('Set MONGODB_URI and DHUN_ADMIN_EMAIL/DHUN_ADMIN_PASSWORD in backend/.env.');
const id = randomUUID().slice(0, 8);
const accounts = { listener: `qa-listener-${id}@example.test`, artist: `qa-artist-${id}@example.test` };
const createdUserIds = [];
const request = async (route, { method = 'GET', token, body, headers = {} } = {}) => {
  const response = await fetch(`${base}${route}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body });
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : await response.arrayBuffer();
  return { status: response.status, data, headers: response.headers };
};
const assertStatus = (result, status, label) => { if (result.status !== status) throw new Error(`${label}: expected HTTP ${status}, got ${result.status}: ${JSON.stringify(result.data)}`); };
const makeWav = () => {
  const sampleRate = 8000, samples = sampleRate / 4, dataSize = samples * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0); buffer.writeUInt32LE(36 + dataSize, 4); buffer.write('WAVE', 8);
  buffer.write('fmt ', 12); buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20); buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24); buffer.writeUInt32LE(sampleRate * 2, 28); buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36); buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples; i++) buffer.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * i / sampleRate) * 5000), 44 + i * 2);
  return buffer;
};

await mongoose.connect(process.env.MONGODB_URI);
try {
  const health = await request('/api/health'); assertStatus(health, 200, 'health');
  if (!health.headers.get('x-content-type-options')) throw new Error('Helmet security header x-content-type-options is missing.');

  assertStatus(await request('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'not-an-email', password: 'short', displayName: 'X' }) }), 400, 'invalid registration payload');
  assertStatus(await request('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'not-an-email', password: 'x' }) }), 400, 'invalid login payload');
  assertStatus(await request('/api/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: '' }) }), 400, 'empty refresh token');
  assertStatus(await request('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }), 400, 'logout without refresh token');
  assertStatus(await request('/api/auth/me'), 401, 'profile without token');
  assertStatus(await request('/api/auth/me', { token: 'not-a-valid-jwt' }), 401, 'malformed access token');
  assertStatus(await request('/api/auth/me', { headers: { Authorization: 'Bearer token with spaces' } }), 401, 'malformed bearer header');

  const register = async (email, role) => {
    const result = await request('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName: 'Dhun QA', email, password: 'Dhun-QA-Password-2027!', role }) });
    assertStatus(result, 201, `register ${role}`); createdUserIds.push(result.data.data.user.id); return result.data.data;
  };
  const listener = await register(accounts.listener, 'user');
  assertStatus(await request('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName: 'Duplicate', email: accounts.listener, password: 'Dhun-QA-Password-2027!' }) }), 409, 'duplicate email registration');
  const artist = await register(accounts.artist, 'artist');
  const escalation = await register(`qa-escalation-${id}@example.test`, 'admin');
  createdUserIds.push(escalation.user.id);
  if (escalation.user.role !== 'user') throw new Error('Public registration allowed admin role escalation.');

  assertStatus(await request('/api/auth/me', { token: listener.accessToken }), 200, 'authenticated profile');
  assertStatus(await request('/api/artist/dashboard', { token: 'broken-token' }), 401, 'invalid token on protected artist route');
  assertStatus(await request('/api/admin/users?role=owner', { token: await (async () => { const x = await request('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: adminEmail, password: adminPassword }) }); return x.data.data.accessToken; })() }), 400, 'invalid admin role filter');
  assertStatus(await request('/api/admin/overview'), 401, 'admin route without token');
  assertStatus(await request('/api/admin/overview', { token: listener.accessToken }), 403, 'listener blocked from admin');
  assertStatus(await request('/api/admin/overview', { token: artist.accessToken }), 403, 'artist blocked from admin');
  assertStatus(await request('/api/artist/dashboard', { token: listener.accessToken }), 403, 'listener blocked from artist dashboard');
  assertStatus(await request('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: accounts.listener, password: 'wrong-password' }) }), 401, 'invalid password');

  const adminLogin = await request('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: adminEmail, password: adminPassword }) });
  assertStatus(adminLogin, 200, 'admin login');
  const adminToken = adminLogin.data.data.accessToken;
  assertStatus(await request('/api/admin/users', { token: adminToken }), 200, 'admin user listing');
  assertStatus(await request('/api/admin/users/not-an-id/status', { method: 'PATCH', token: adminToken, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isActive: false }) }), 400, 'invalid user id');
  assertStatus(await request(`/api/admin/users/${adminLogin.data.data.user.id}/status`, { method: 'PATCH', token: adminToken, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isActive: false }) }), 400, 'admin cannot deactivate own account');

  const badMimeForm = new FormData();
  badMimeForm.append('title', 'Dhun invalid MIME'); badMimeForm.append('durationSeconds', '1'); badMimeForm.append('rightsConfirmed', 'true');
  badMimeForm.append('audio', new Blob(['not audio'], { type: 'application/x-executable' }), 'payload.exe');
  assertStatus(await request('/api/artist/submissions', { method: 'POST', token: artist.accessToken, body: badMimeForm }), 415, 'unsupported upload MIME type');

  const form = new FormData();
  form.append('title', `Dhun QA Audio ${id}`); form.append('albumName', 'QA fixture'); form.append('genre', 'Test');
  form.append('durationSeconds', '1'); form.append('rightsConfirmed', 'true'); form.append('rightsNotes', 'Original synthetic QA tone generated by the test suite.');
  form.append('audio', new Blob([makeWav()], { type: 'audio/wav' }), 'qa-tone.wav');
  const submitted = await request('/api/artist/submissions', { method: 'POST', token: artist.accessToken, body: form });
  assertStatus(submitted, 201, 'artist audio submission');
  const submissionId = submitted.data.data._id;
  const otherArtistSubmissions = await request('/api/artist/submissions', { token: listener.accessToken });
  assertStatus(otherArtistSubmissions, 403, 'non-artist cannot access artist submissions');
  assertStatus(await request(`/api/admin/submissions/${submissionId}/review`, { method: 'PATCH', token: adminToken, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'rejected', reviewNotes: '' }) }), 400, 'rejection requires review reason');
  const approved = await request(`/api/admin/submissions/${submissionId}/review`, { method: 'PATCH', token: adminToken, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'approved', reviewNotes: 'Automated QA approval of generated test audio.' }) });
  assertStatus(approved, 200, 'admin approval');
  assertStatus(await request(`/api/admin/submissions/${submissionId}/review`, { method: 'PATCH', token: adminToken, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'approved', reviewNotes: 'duplicate review attempt' }) }), 409, 'duplicate moderation action');
  const catalogue = await request('/api/player/tracks'); assertStatus(catalogue, 200, 'public catalogue');
  const track = catalogue.data.data.find((item) => item.title === `Dhun QA Audio ${id}`);
  if (!track) throw new Error('Approved test track was not published into the public catalogue.');
  const access = await request(`/api/player/tracks/${track._id}/access`); assertStatus(access, 200, 'playback access');
  const streamUrl = new URL(access.data.data.streamUrl);
  const stream = await fetch(streamUrl, { headers: { Range: 'bytes=0-11' } });
  if (stream.status !== 206) throw new Error(`Audio range stream expected HTTP 206, got ${stream.status}.`);
  if ((await stream.arrayBuffer()).byteLength !== 12) throw new Error('Audio range response did not return the requested byte range.');
  const invalidRange = await fetch(streamUrl, { headers: { Range: 'bytes=999999-1000000' } });
  if (invalidRange.status !== 416) throw new Error(`Out-of-bounds audio range expected HTTP 416, got ${invalidRange.status}.`);

  const rejectForm = new FormData();
  rejectForm.append('title', `Dhun QA Rejected ${id}`); rejectForm.append('durationSeconds', '1'); rejectForm.append('rightsConfirmed', 'true');
  rejectForm.append('audio', new Blob([makeWav()], { type: 'audio/wav' }), 'qa-rejected.wav');
  const rejectedSubmission = await request('/api/artist/submissions', { method: 'POST', token: artist.accessToken, body: rejectForm });
  assertStatus(rejectedSubmission, 201, 'second artist submission');
  const rejected = await request(`/api/admin/submissions/${rejectedSubmission.data.data._id}/review`, { method: 'PATCH', token: adminToken, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'rejected', reviewNotes: 'Rejected by automated QA.' }) });
  assertStatus(rejected, 200, 'admin rejection');
  const rejectedTrack = await Track.findOne({ title: `Dhun QA Rejected ${id}` });
  if (rejectedTrack) throw new Error('Rejected release unexpectedly created a published track.');

  const refreshToken = listener.refreshToken;
  assertStatus(await request('/api/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: 'unknown-refresh-token' }) }), 401, 'unknown refresh token');
  const refreshed = await request('/api/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }) });
  assertStatus(refreshed, 200, 'refresh token rotation');
  assertStatus(await request('/api/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }) }), 401, 'refresh token replay rejected');

  // Concurrent refreshes must not mint two independently usable descendants.
  const concurrentUser = await register(`qa-concurrent-${id}@example.test`, 'user');
  const concurrentResults = await Promise.all([
    request('/api/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: concurrentUser.refreshToken }) }),
    request('/api/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: concurrentUser.refreshToken }) }),
  ]);
  if (concurrentResults.filter((result) => result.status === 200).length !== 1 || concurrentResults.filter((result) => result.status === 401).length !== 1) {
    throw new Error(`Concurrent refresh should produce one success and one rejection; received ${concurrentResults.map((result) => result.status).join(', ')}.`);
  }
  const concurrentWinner = concurrentResults.find((result) => result.status === 200);
  assertStatus(await request('/api/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: concurrentWinner.data.data.refreshToken }) }), 401, 'concurrent replay revokes refresh family');

  // Verify account deactivation invalidates existing access tokens and reactivation requires login.
  assertStatus(await request(`/api/admin/users/${listener.user.id}/status`, { method: 'PATCH', token: adminToken, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isActive: false }) }), 200, 'deactivate listener');
  assertStatus(await request('/api/auth/me', { token: listener.accessToken }), 401, 'deactivated account access denied');
  assertStatus(await request(`/api/admin/users/${listener.user.id}/status`, { method: 'PATCH', token: adminToken, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isActive: true }) }), 200, 'reactivate listener');
  const reactivatedLogin = await request('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: accounts.listener, password: 'Dhun-QA-Password-2027!' }) });
  assertStatus(reactivatedLogin, 200, 'login after reactivation');
  assertStatus(await request('/api/auth/logout-all', { method: 'POST', token: reactivatedLogin.data.data.accessToken }), 200, 'logout all sessions');
  assertStatus(await request('/api/auth/me', { token: reactivatedLogin.data.data.accessToken }), 401, 'logout-all invalidates access token');
  assertStatus(await request('/api/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: reactivatedLogin.data.data.refreshToken }) }), 401, 'logout-all revokes refresh token');

  console.log('PASS: validation, duplicate registration, malformed/missing tokens, role enforcement, admin escalation protection, admin self-protection, upload, moderation, duplicate-review protection, publish, HTTP range playback, rejection, refresh-token replay, account deactivation/reactivation and logout-all invalidation.');
} finally {
  if (createdUserIds.length) {
    const uploaded = await ArtistSubmission.find({ artist: { $in: createdUserIds } }).select('audioStorageKey').lean();
    await Promise.all(uploaded.filter((item) => item.audioStorageKey).map((item) => unlink(path.resolve('storage/audio', path.basename(item.audioStorageKey))).catch(() => {})));
    await ArtistSubmission.deleteMany({ artist: { $in: createdUserIds } });
    await Track.deleteMany({ artistOwner: { $in: createdUserIds } });
    await RefreshToken.deleteMany({ user: { $in: createdUserIds } });
    await User.deleteMany({ _id: { $in: createdUserIds } });
  }
  await mongoose.disconnect();
}
