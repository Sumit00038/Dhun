# Dhun verification status — 1 January 2027

This report separates code changes and test coverage from checks actually executed. A test script existing in the repository does not mean its assertions have passed.

## Security and edge-case work added in this revision

- Access-token middleware now rejects malformed `Authorization` headers rather than accepting a token prefix with extra fields.
- Logout now returns a controlled HTTP 400 when the refresh token is missing instead of relying on an unguarded request body value.
- Refresh-token rotation now atomically claims an unused token. This closes the read-then-save race where simultaneous refresh requests could both mint new sessions. A losing/replayed request revokes the token family.
- Expanded the end-to-end integration script to cover invalid registration/login payloads, duplicate email, missing/malformed credentials, admin-role escalation, role boundaries, invalid admin filters/IDs, admin self-deactivation, upload MIME rejection, required rejection feedback, duplicate moderation, HTTP range bounds, refresh replay/concurrency, account deactivation/reactivation, and logout-all invalidation.

## Implemented in this project revision

- Web login and registration forms connected to the existing auth endpoints.
- Access/refresh token persistence, refresh on app startup, sign-out, and a StrictMode-safe shared refresh request.
- First-admin bootstrap script using environment variables; public registration cannot create admin accounts.
- Artist audio upload (one file, 50 MB maximum, allow-listed audio MIME types) to private local disk storage.
- Admin approval creates a published track only when an audio upload exists; rejection does not publish a track.
- Public catalogue playback access and HTTP byte-range streaming for published, rights-approved local audio.
- Docker Compose MongoDB service, model tests, end-to-end integration test script, and concurrent HTTP load-test script.
- Production startup guard for MongoDB URI and non-placeholder JWT secrets.

## Checks actually run in this environment

- `node --check` passed for the changed authentication middleware, auth controller, token service, and integration test script.
- ZIP archive contents were inspected.
- `npm install --ignore-scripts --no-audit --no-fund` timed out; dependencies were not confirmed installed.
- `npm test --workspace=backend` was attempted and failed before test execution because `mongoose` was unavailable.
- `npm run build:web` was attempted and failed because `vite` was unavailable.

## Not verified — do not treat as passed

- Backend unit/model test assertions: not run; the test command failed during module loading because `mongoose` was missing.
- Vite production build and JSX compilation: not run; the build command could not find `vite`.
- MongoDB integration suite: not run; no running MongoDB/API instance and seeded admin were available.
- Concurrent refresh, upload rejection, moderation, and playback assertions: added to the integration script, but not executed here.
- Browser-level login/register and artist/admin workflow: not run in a browser.
- Full security assessment (penetration testing, dependency audit, fuzzing, infrastructure review) and production load testing: not performed.
- Production deployment: not performed.

## Required local verification

Follow `DEPLOYMENT-CHECKLIST.md`. Run backend tests and the frontend production build. Then start MongoDB and the API, seed a dedicated admin, and run the integration suite. Run load tests only against a disposable local/staging environment. Fix all failures and repeat. Before production, use private persistent object storage, HTTPS, production CORS allow-listing, backups, monitoring, alerting, and a managed secrets store.
