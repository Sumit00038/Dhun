# Dhun — Music Streaming Platform

Lightweight, Spotify-inspired music platform focused on **fast loading**, easy discovery, playlists, and **unlimited listening** without a mandatory subscription.

> **Important**: Dhun only streams properly licensed music or authorised artist uploads. Never scrape Spotify, YouTube, or any other source.

## Architecture Overview

| Layer            | Technology                  |
|------------------|-----------------------------|
| Web Frontend     | React + Vite                |
| Mobile (later)   | React Native + Expo         |
| Backend          | Node.js + Express           |
| Database         | MongoDB                     |
| Audio Storage    | Private local disk (development); object storage for production |
| Auth             | JWT + bcrypt                |

One shared API serves both web and future mobile clients.

## Project Structure

```
dhun/
├── apps/
│   ├── web/          # React + Vite web app
│   └── mobile/       # React Native (Phase 9)
├── backend/          # Express API
├── shared/           # Shared types & constants
└── docs/             # Architecture & API docs
```

## Quick Start (local development)

### Prerequisites
- Node.js 20.19+ or 22.12+ (required by the current Vite toolchain)
- MongoDB running locally (or a cloud connection string)

### 1. Install dependencies

```bash
cd dhun
npm install
```

### 2. Start MongoDB (Docker option)

```bash
docker compose up -d mongodb
```

### 3. Configure environment

```bash
cp backend/.env.example backend/.env
# Edit backend/.env with your MongoDB URI and secrets
```

### 4. Create the first administrator

Set `DHUN_ADMIN_EMAIL`, `DHUN_ADMIN_PASSWORD` (12+ characters) and `DHUN_ADMIN_NAME` in `backend/.env`, then run:

```bash
npm run seed:admin --workspace=backend
```

### 5. Run development servers

```bash
# Terminal 1 – Backend
npm run dev:backend

# Terminal 2 – Web
npm run dev:web

# Or both together (requires concurrently)
npm run dev
```

- Frontend: http://localhost:5173
- Backend health: http://localhost:5000/api/health

## Development Roadmap

| Phase | Focus                              | Status      |
|-------|------------------------------------|-------------|
| 1     | Project foundation                 | ✅ Done     |
| 2     | Authentication & user management   | UI + API implemented; integration tests pending |
| 3     | Music catalogue & search           | Basic catalogue; search is client-side |
| 4     | Music player                       | Browser player + local audio streaming path |
| 5     | Playlists & favourites             | Implemented; integration tests pending |
| 6     | Artist Studio                      | Profile, analytics, upload + submissions |
| 7     | Admin dashboard                    | Review, publish, user controls |
| 8     | Testing & deployment               | In progress; external staging/deployment required |
| 9     | Android app                        | Placeholder only |

## Core Principles

- No mandatory subscription to listen
- No artificial skip or song limits
- Fast, lightweight UI
- Proper licensing only
- Admin moderation & copyright protection
- Modular monolith first, scale later

## License

Private / All rights reserved for now.


## Phase 4 — Music Player

The web player now includes playback controls, seeking, volume, shuffle/repeat, queue management, a mini/expanded player, and recently-played API support. See [`docs/phase-4-player.md`](docs/phase-4-player.md) for API contracts, licensed-source requirements, setup and remaining integration work.

The player only lists tracks marked published and rights-approved. The current project includes private local-disk artist audio uploads (50 MB limit) and HTTP byte-range streaming after admin approval. This is suitable for local development and a small persistent self-hosted server, not ephemeral/serverless production. For production scale, configure private object storage and signed delivery URLs.


## Phase 5 — Playlists & Favourites

Dhun now includes owner-controlled playlists (private by default), add/remove/reorder track operations, public/private visibility, and saved favourites. See [`docs/phase-5-playlists-favourites.md`](docs/phase-5-playlists-favourites.md) and the Phase 5 endpoints in [`docs/api-documentation.md`](docs/api-documentation.md).


## Phase 6 — Artist Studio
Artist-only profile management, release submissions with audio files and rights declarations, review status tracking and playback analytics. See [Phase 6 documentation](docs/phase-6-artist-dashboard.md).

## Phase 7 — Admin Dashboard
Admin-only platform overview, release moderation, reviewer notes, publication of uploaded audio, and user account suspension/reactivation. See [Phase 7 documentation](docs/phase-7-admin-dashboard.md). Artist rights declarations are not independent legal verification.

## Verification commands

```bash
npm test --workspace=backend
npm run build:web
npm run load-test --workspace=backend
```

See [`DEPLOYMENT-CHECKLIST.md`](DEPLOYMENT-CHECKLIST.md) for local setup, moderation testing and production blockers.
