# Refresh Token Rotation – Implementation Notes

## Why Rotation?

If a refresh token is stolen, the attacker can keep generating new access tokens indefinitely.
**Rotation** makes every refresh token single-use:

1. Client presents refresh token A
2. Server marks A as `isUsed = true`
3. Server issues a brand-new refresh token B (same family)
4. Next time the client must use B
5. If anyone ever presents the old token A again → **reuse detected** → entire family is revoked

This dramatically reduces the window of usefulness of a stolen token.

## Key Files

| File | Responsibility |
|------|----------------|
| `models/RefreshToken.js` | Stores **hashed** tokens + family + used/revoked flags |
| `services/token.service.js` | `rotateRefreshToken()` – the core rotation logic |
| `services/auth.service.js` | High-level register / login / refresh / logout |
| `middleware/auth.middleware.js` | `protect` + `restrictTo` + tokenVersion check |
| `controllers/auth.controller.js` | HTTP layer |
| `routes/auth.routes.js` | `/auth/refresh` endpoint |

## Token Lifetimes

- **Access Token**: 15 minutes (JWT)
- **Refresh Token**: 30 days (opaque, stored hashed)

## Endpoints

```
POST /api/auth/register
POST /api/auth/login
POST /api/auth/refresh          ← rotation happens here
POST /api/auth/logout           (current device)
POST /api/auth/logout-all       (all devices – protected)
GET  /api/auth/me               (protected)
```

## Client Flow (recommended)

```js
// After login / register store both tokens
localStorage.setItem('accessToken', data.accessToken);
localStorage.setItem('refreshToken', data.refreshToken);

// On every API call
headers: { Authorization: `Bearer ${accessToken}` }

// When you receive 401
const res = await fetch('/api/auth/refresh', {
  method: 'POST',
  body: JSON.stringify({ refreshToken: localStorage.getItem('refreshToken') })
});
const { accessToken, refreshToken } = (await res.json()).data;
// Update both tokens in storage
```

## Security Features Implemented

- Tokens are **hashed** (SHA-256) before storage
- **Family tracking** – all tokens from one login session share a family id
- **Reuse detection** – presenting an already-used token revokes the whole family
- **tokenVersion** on User – password change or “logout everywhere” instantly invalidates all access tokens
- Strict rate limiting on auth endpoints
- Short-lived access tokens

## Future Improvements

- Move refresh tokens to Redis for higher throughput
- Add device name / last used timestamp to the RefreshToken document
- Support httpOnly Secure cookies for the refresh token on web
