# Dhun — Phase 5: Playlists & Favourites

## Scope

Phase 5 adds a personal music library on top of the catalogue and player. It does not add artist uploads, admin moderation, subscriptions, recommendations or native mobile screens.

## Features delivered in this phase

- Create and delete playlists; update playlist name, description, artwork URL and visibility.
- Private-by-default playlists with explicit public/private switching.
- Add approved published tracks, remove tracks and reorder the complete playlist.
- Playlist ownership checks on every mutation and private-playlist read.
- Public playlist metadata endpoint and public playlist read support.
- Save and unsave favourite tracks; list favourite tracks and favourite IDs.
- Duplicate favourites are prevented by a unique `(user, track)` index.
- Web Library view for playlists and favourites, playlist selection, track add/remove, ordering, visibility and deletion.
- Responsive dark UI with the existing charcoal/violet design.

## Data model

`Playlist` stores owner, name, description, visibility, optional artwork URL and an ordered array of Track ObjectIds. `Favorite` stores user and track references with a unique compound index. Both use timestamps.

## API security rules

- All playlist mutations require a valid access token and the authenticated user must own the playlist.
- Private playlists are readable only by their owner.
- Public playlists expose metadata and approved published tracks only.
- A track can be added to a playlist or favourites only when it is published and has `rightsStatus: approved`.
- Playlist names are limited to 80 characters, descriptions to 300, and playlists to 500 tracks.
- Reordering requires every stored track ID exactly once; duplicates, omissions and foreign IDs are rejected.

## Frontend integration

The Library tab reads the access token from `localStorage` key `dhun_access_token`, matching the existing player history convention. It shows a login-required state when no token is present. After authentication, it loads `/library/playlists/mine` and `/library/favorites`. Discover track rows expose favourite and add-to-selected-playlist actions.

## Verification notes

Backend source files pass Node.js syntax checks. Full integration testing requires a running MongoDB instance, configured JWT secrets, a valid access token, and published/licensed catalogue tracks. The web production build could not be run in this environment because npm dependency installation did not complete. No live database or real account data was modified.
