# Dhun local verification and deployment checklist

## Local prerequisites
- Node.js 20.19+ or 22.12+ (required by the current Vite toolchain).
- Docker Desktop with Compose, or a reachable MongoDB 7 instance.
- A dedicated admin email and unique password (12+ characters).

## Start MongoDB
```bash
docker compose up -d mongodb
```

## Configure environment
Copy `backend/.env.example` to `backend/.env`, set unique random `JWT_SECRET` and `JWT_REFRESH_SECRET` values (32+ characters), set `MONGODB_URI=mongodb://127.0.0.1:27017/dhun`, and set the admin bootstrap values. Copy `apps/web/.env.example` to `apps/web/.env` and set `VITE_API_URL=http://localhost:5000/api`.

## Install and run
```bash
npm install
npm run seed:admin --workspace=backend
npm run dev
```
Frontend: `http://localhost:5173`; API health: `http://localhost:5000/api/health`.

## Test the release flow
1. Register an Artist account in the web UI.
2. Open Artist Studio, complete the release form, attach an audio file you own or are licensed to distribute, and submit.
3. Sign in with the seeded admin account in another browser profile.
4. Open Admin, review the rights declaration, then approve or reject with feedback.
5. Sign in as the artist and verify the submission status. Approved releases should appear in Discover and play through the API's HTTP range streaming endpoint.

The artist checkbox/declaration is not legal verification. Only upload content you own or are authorized to distribute. Local disk storage is for development/small self-hosted deployments; use private object storage and signed URLs for production scale.

## Automated checks
```bash
npm test --workspace=backend
npm run build:web
npm run test:integration --workspace=backend
npm run load-test --workspace=backend
```

The integration test requires the API running, MongoDB available, and a seeded admin account. It creates and cleans up temporary QA users and synthetic audio.

Optional load-test variables: `DHUN_BASE_URL`, `TEST_PATH`, `CONCURRENCY` (max 200), `REQUESTS`.

## Production deployment blockers
A live deployment is not performed by this repository. Before production, provision a managed MongoDB database, persistent private audio object storage, a hosting provider, HTTPS domain, secrets manager, backups, monitoring and alerting. Set production CORS origins and secure secrets. Run load and security tests against staging before public release. Local filesystem audio is not suitable for ephemeral serverless hosting.
