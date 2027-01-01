# Dhun — Phase 6: Artist Dashboard (Artist Studio)

## Scope
Phase 6 adds an artist-only workspace. Routes are protected by the existing JWT middleware and `artist` role. Regular listeners cannot access artist APIs.

## Included
- Artist profile: stage name, biography, avatar and cover image URLs, genres, and social links.
- Dashboard summary: total approved-track plays, unique listeners, last-30-day plays, published-track count, and pending submission count.
- Top-track analytics based on `PlaybackHistory` joined to approved, published tracks owned by the artist.
- Track metadata submission with duration, artwork URL, release date, genre, and an explicit rights declaration.
- Submission history with pending / approved / rejected state and review notes.
- Responsive Artist Studio UI consistent with Dhun's charcoal and violet theme.

## API
All endpoints require `Authorization: Bearer <access-token>` and a user whose role is `artist`.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/artist/dashboard` | Profile, KPI summary, submission counts and top tracks |
| GET | `/api/artist/profile` | Get or initialize artist profile |
| PATCH | `/api/artist/profile` | Update artist profile |
| GET | `/api/artist/submissions` | List own track submissions |
| POST | `/api/artist/submissions` | Submit track metadata and rights declaration |

## Important integration boundary
Artist submissions now accept one audio file (MP3, WAV, M4A, AAC, OGG, FLAC or WebM; maximum 50 MB) into private local disk storage. The upload is not publicly served. Admin approval in Phase 7 creates the published `Track` record. Local disk is a development/small self-hosted option; production scale should use private object storage and signed URLs. The artist rights declaration is not legal verification.

## Data / security notes
- Submission ownership is assigned from the authenticated user, never from request input.
- Artist endpoints are role-restricted on the server.
- URLs are parsed and limited to HTTP(S); audio delivery remains governed by the existing approved-track playback access checks.
- Rights confirmation is required before submission.
- Dashboard play metrics include only approved and published tracks owned by the authenticated artist.

## Manual verification checklist
1. Sign in with an `artist` role and open Artist Studio.
2. Sign in as a regular `user` and verify artist API calls return 403.
3. Save profile fields and reload the page to confirm persistence.
4. Submit track metadata without rights confirmation and verify validation fails.
5. Submit with rights confirmation and verify it appears as `pending`.
6. Verify another artist cannot read or modify the first artist's profile or submissions.
7. Add approved `Track` records with `artistOwner` set, record play history, and verify KPI / top-track aggregation.
8. Confirm an uploaded submission remains unavailable until an admin approves it; then verify it appears in the public catalogue and can be streamed.
