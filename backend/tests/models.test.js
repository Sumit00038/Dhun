import test from 'node:test';
import assert from 'node:assert/strict';
import Track from '../src/models/Track.js';
import ArtistSubmission from '../src/models/ArtistSubmission.js';

test('track schema requires title, artist and duration but permits local audio storage', async () => {
  const track = new Track({ title: 'Test track', artistName: 'Dhun QA', durationSeconds: 30, audioStorageKey: 'fixture.mp3', audioMimeType: 'audio/mpeg', rightsStatus: 'approved', isPublished: true });
  await assert.doesNotReject(track.validate());
});

test('track schema rejects missing required duration', async () => {
  const track = new Track({ title: 'Incomplete', artistName: 'Dhun QA' });
  await assert.rejects(track.validate(), /durationSeconds/);
});

test('artist submission requires affirmative rights declaration', async () => {
  const submission = new ArtistSubmission({ artist: '507f1f77bcf86cd799439011', title: 'Test', durationSeconds: 30, rightsConfirmed: false });
  await assert.rejects(submission.validate(), /rightsConfirmed/);
});
