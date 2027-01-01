# Dhun Architecture

## High-level Layers

1. **Client applications** – React Web (primary), React Native Android (later)
2. **API layer** – Node.js + Express, REST, JWT auth
3. **Business logic** – Music, Users, Playlists, Artists, Search, Playback permissions
4. **Data**
   - MongoDB → users, tracks, playlists, metadata, licenses
   - Object storage (R2/S3) → audio files + artwork
5. **Delivery** – CDN, licensed providers, email, monitoring

## Key Decisions

- **Modular monolith** initially – easier to develop and debug than microservices.
- **Single shared API** for web and mobile.
- **Signed / short-lived URLs** for audio playback (never expose private storage permanently).
- **Admin approval required** for all artist uploads.
- **Role-based access**: user / artist / admin.

## Playback Flow

1. Client requests track by ID
2. Backend verifies published + approved + licence
3. Backend issues short-lived signed URL or session
4. CDN / storage delivers progressive stream
5. Client plays; history & stats updated

## Security Highlights

- Argon2id / bcrypt password hashing
- JWT + refresh tokens
- Rate limiting on auth, search, upload
- Input validation (Zod)
- Private audio behind authorised access
- Audit logs for admin actions
- Copyright takedown process

## Performance Targets (engineering goals)

- Initial page load ≤ 2.5 s
- Cached API responses ≤ 300 ms
- Playback start ≤ 2 s (good network)
- Smooth 60 FPS UI
