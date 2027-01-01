# Database Design (MongoDB)

## Collections

| Collection        | Purpose                                      |
|-------------------|----------------------------------------------|
| users             | Accounts, profiles, roles                    |
| artists           | Artist profiles & verification               |
| tracks            | Song metadata + storage key + licence ref    |
| albums            | Album details & artwork                      |
| genres            | Music categories                             |
| playlists         | Playlist ownership & visibility              |
| playlistTracks    | Ordered tracks inside playlists              |
| listeningHistory  | Recently played                              |
| favorites         | Liked songs                                  |
| licenses          | Rights evidence                              |
| reports           | Copyright & user reports                     |
| uploads           | Upload & moderation status                   |

## Example Track Document

```json
{
  "title": "Song Name",
  "artistId": "ObjectId",
  "albumId": "ObjectId",
  "genreId": "ObjectId",
  "artworkUrl": "https://...",
  "audioSource": "licensed_upload",
  "audioStorageKey": "tracks/xyz.mp3",
  "duration": 215,
  "licenseId": "ObjectId",
  "status": "approved",
  "isPublished": true,
  "createdAt": "ISODate",
  "updatedAt": "ISODate"
}
```

## Relationships

- Artist 1 → N Albums
- Album 1 → N Tracks
- User 1 → N Playlists
- Playlist N ↔ N Tracks (via playlistTracks)
- Every published track must reference a valid licence
- Track must be `status: approved` before public visibility
