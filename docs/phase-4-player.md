# Phase 4 — Music Player

## Implemented in this phase

- Web audio playback using the browser's native audio engine.
- Play/pause, previous/next, seeking, elapsed/total duration and volume.
- Shuffle, repeat off/all/one, add-to-queue, queue panel and expanded player.
- Recently-played persistence API for authenticated users.
- Public playable-track listing that only returns published, rights-approved tracks.
- Playback-access API that only returns HTTPS URLs for published, rights-approved tracks and rejects expired URLs.
- Responsive dark charcoal/violet web player UI with empty, loading and error states.

## API

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/api/player/tracks?page=1&limit=20` | No | List published, approved tracks |
| GET | `/api/player/tracks/:trackId/access` | No | Obtain the track's current authorised, time-limited HTTPS URL |
| POST | `/api/player/history` | Bearer access token | Record a playback event |
| GET | `/api/player/history/recent?limit=20` | Bearer access token | Read recent listening history |

## Track delivery contract

A track can be listed only when `isPublished=true` and `rightsStatus=approved`. The `streamUrl` and `streamUrlExpiresAt` fields are private model fields and are never returned by the catalogue endpoint. The access endpoint returns them only after checking the rights state, HTTPS protocol and expiry time.

The upload/storage integration must generate a short-lived URL from a source Dhun is authorised to distribute, then update `streamUrl` and `streamUrlExpiresAt`. Do not store Spotify/YouTube page URLs, extracted streams, or audio without distribution rights. The current ZIP does not include a licensed audio provider, object-storage credentials, artist upload flow or admin rights-review workflow, so real catalogue playback remains dependent on that integration.

## Frontend configuration

Set `VITE_API_URL` to the backend API base URL. If omitted, the web app uses `http://localhost:5000/api`.

For history tracking, the frontend looks for the existing access token at `localStorage.dhun_access_token`. If the auth UI uses a different token key, update that one reference or centralise token access in the auth client.

## Background playback

The web player uses a persistent `<audio>` element outside the page sections, which supports playback while navigating within the app and generally while the browser tab is backgrounded. Browser/OS policies still control background audio and lock-screen controls. Native iOS/Android background playback requires the React Native/Expo app and a native audio module; `apps/mobile` in the supplied project is only a placeholder, so native background playback is not implemented in this web phase.

## Verification still required

- Configure a real licensed audio source that returns short-lived HTTPS URLs.
- Add approved track records with valid URLs and future expiry timestamps.
- Connect the login UI/token storage to the history API.
- Exercise playback, range seeking, expiry refresh, and background behavior on target browsers/devices.
