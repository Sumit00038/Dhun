# Phase 7 — Admin Dashboard

## Scope delivered

- Admin-only overview with account, artist, published-track, play-event and submission-status totals.
- Paginated moderation queue with pending / approved / rejected filters.
- Submission review with reviewer identity, timestamp and notes.
- Mandatory feedback for rejected submissions.
- Atomic pending-only review updates to prevent overwriting an already-reviewed item.
- User search by name/email and role filter.
- Account suspension/reactivation with token-version increment to invalidate existing sessions.
- Server-side role checks on every admin endpoint.
- Responsive Admin view in the Dhun web app.

## API

- `GET /api/admin/overview`
- `GET /api/admin/submissions?status=pending&limit=20&page=1`
- `PATCH /api/admin/submissions/:submissionId/review`
- `GET /api/admin/users?role=artist&search=&limit=20&page=1`
- `PATCH /api/admin/users/:userId/status`

See [API documentation](api-documentation.md) for request/response behaviour.

## Publishing and rights boundary

Approval now requires an uploaded audio file and creates a published, rights-approved `Track` associated with the submitting artist. The player streams local audio through an API endpoint that supports HTTP byte ranges and only serves tracks whose `isPublished` and `rightsStatus` values permit playback. Artist rights declarations are not independent legal verification; admins must apply Dhun's rights review policy before approving.

Local audio files are stored under `backend/storage/audio` and are excluded from Git. This is intended for development and small self-hosted installations with persistent disks. For production scale or ephemeral hosting, replace local disk with private object storage, malware/content validation, signed delivery URLs, retention rules and backup policies.

## Admin account setup

The app does not expose public self-registration as an administrator. Use `npm run seed:admin --workspace=backend` with dedicated `DHUN_ADMIN_*` environment variables to create the first administrator. Public registration only permits listener or artist roles. The web app now includes login, registration, refresh-token session restoration and sign-out.

## Validation still required

- Run the backend against a test MongoDB database and exercise all role/permission paths.
- Verify that an artist/user receives HTTP 403 from every `/api/admin/*` endpoint.
- Verify concurrent review attempts: only one should succeed.
- Verify deactivation invalidates old access tokens and reactivation requires sign-in again.
- Run the Vite production build and browser-level tests after installing workspace dependencies.
- Confirm MongoDB backup/restore and persistent audio storage on the actual deployment platform.
