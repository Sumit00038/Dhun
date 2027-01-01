# Dhun API Documentation (v1)

Base URL (development): `http://localhost:5000/api`

## Health

| Method | Endpoint     | Description          |
|--------|--------------|----------------------|
| GET    | /health      | Service health check |

## Authentication (Phase 2)

| Method | Endpoint          | Description              |
|--------|-------------------|--------------------------|
| POST   | /auth/register    | Create account           |
| POST   | /auth/login       | Login, receive JWT       |
| GET    | /auth/me          | Current user profile     |
| POST   | /auth/refresh     | Refresh access token     |
| POST   | /auth/forgot      | Request password reset   |

## Music (Phase 3+)

| Method | Endpoint              | Description                |
|--------|-----------------------|----------------------------|
| GET    | /tracks               | Browse / paginated tracks  |
| GET    | /tracks/:id           | Track details              |
| GET    | /search?q=            | Search songs, artists…     |
| POST   | /playback/:id         | Request authorised stream  |

## Playlists (Phase 5)

| Method | Endpoint                    | Description          |
|--------|-----------------------------|----------------------|
| POST   | /playlists                  | Create playlist      |
| GET    | /playlists                  | User’s playlists     |
| POST   | /playlists/:id/tracks       | Add track            |
| DELETE | /playlists/:id/tracks/:tid  | Remove track         |

## Artist & Admin (Phase 6–7)

| Method | Endpoint                 | Description               |
|--------|--------------------------|---------------------------|
| POST   | /artist/tracks           | Submit new track          |
| PATCH  | /admin/tracks/:id        | Approve / reject          |
| GET    | /admin/reports           | Copyright reports         |

All protected routes require `Authorization: Bearer <token>`.

## Phase 5 — Playlists & Favourites

All `/api/library` routes use the shared access-token middleware where indicated.

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/library/playlists` | Required | Create an owned playlist (`name`, optional `description`, `visibility`) |
| GET | `/library/playlists/mine` | Required | List the current user's playlists |
| GET | `/library/playlists/public` | Public | Browse public playlists (`limit`, max 50) |
| GET | `/library/playlists/:playlistId` | Optional | Read a public playlist or the owner's private playlist |
| PATCH | `/library/playlists/:playlistId` | Required, owner | Update name, description, visibility or HTTPS artwork URL |
| DELETE | `/library/playlists/:playlistId` | Required, owner | Delete a playlist |
| POST | `/library/playlists/:playlistId/tracks` | Required, owner | Add an approved, published track (`trackId`) |
| DELETE | `/library/playlists/:playlistId/tracks/:trackId` | Required, owner | Remove a track |
| PUT | `/library/playlists/:playlistId/tracks/order` | Required, owner | Reorder all tracks (`trackIds`, each exactly once) |
| GET | `/library/favorites` | Required | List saved approved tracks |
| GET | `/library/favorites/ids` | Required | List favourite track IDs |
| POST | `/library/favorites` | Required | Save an approved, published track (`trackId`) |
| DELETE | `/library/favorites/:trackId` | Required | Remove a favourite |

Playlists are private by default. Only their owner can edit them. A private playlist is visible only to its owner. Track additions and favourites are restricted to published tracks with `rightsStatus: approved`; this prevents unlicensed catalogue entries from being saved as playable content. Playlist size is capped at 500 tracks. Favourite uniqueness is enforced by a compound database index on `(user, track)`.


## Artist Studio (Phase 6)
All endpoints below require an access token and the `artist` role.

- `GET /api/artist/dashboard` — artist KPIs, top tracks and submission counts.
- `GET /api/artist/profile` — get or initialize the authenticated artist profile.
- `PATCH /api/artist/profile` — update stage name, bio, image URLs, genres and social links.
- `GET /api/artist/submissions` — list the authenticated artist’s submissions.
- `POST /api/artist/submissions` — multipart/form-data submission with metadata, rights confirmation and one audio file (50 MB maximum).

See `phase-6-artist-dashboard.md` for field constraints and the audio-storage / moderation boundary.

## Admin Dashboard (Phase 7)

All endpoints below require `Authorization: Bearer <accessToken>` and the authenticated account role `admin`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/admin/overview` | Platform totals and submission counts |
| GET | `/api/admin/submissions?status=pending&limit=20&page=1` | Paginated moderation queue; status may be `pending`, `approved`, or `rejected` |
| PATCH | `/api/admin/submissions/:submissionId/review` | Review a pending release with `{ "status": "approved" or "rejected", "reviewNotes": "..." }` |
| GET | `/api/admin/users?role=artist&search=...&limit=20&page=1` | Search and paginate accounts; role may be `user`, `artist`, or `admin` |
| PATCH | `/api/admin/users/:userId/status` | Activate/deactivate an account with `{ "isActive": true or false }` |

A rejection requires a non-empty review note. Review actions only update a submission that is still pending, preventing a second administrator from silently overwriting an earlier decision. The reviewer and review timestamp are stored. Deactivating or reactivating an account increments its token version, invalidating existing sessions; an administrator cannot deactivate their own account.

**Publishing boundary:** approving a submission approves its metadata and rights declaration for the moderation workflow only. It does not create a playable `Track`. Dhun still needs a verified licensed-audio storage/delivery provider and a separate publish step before any audio can be streamed. Do not treat metadata approval as distribution clearance.

## Audio upload and playback

Artist release submissions upload one allow-listed audio file to private local storage. Admin approval creates a published `Track` record; rejection never publishes it. `GET /api/player/tracks/:trackId/access` returns the stream URL only for published, rights-approved tracks. `GET /api/player/tracks/:trackId/stream` supports HTTP byte-range requests for local audio. Local disk storage requires a persistent volume and is not intended for ephemeral/serverless production; use private object storage and signed URLs for production scale.
