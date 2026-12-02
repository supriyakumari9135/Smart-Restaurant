# Smart Restaurant OS — Authentication Lifecycle

## 1. Overview

Authentication in Smart Restaurant OS uses:
- **Short-lived JWT Access Tokens** (`JWT_ACCESS_EXPIRES_IN=15m` default), stored strictly **in memory** inside the frontend Zustand store (`useAuthStore`).
- **Rotating Refresh Tokens** (`JWT_REFRESH_EXPIRES_IN=7d` default), stored in signed `HttpOnly` cookies (`sr_refresh_token`) scoped to `/api/v1/auth` and hashed with SHA-256 in MongoDB (`refreshSessions`).
- **Double-Submit CSRF Token** (`sr_csrf_token` cookie + `X-CSRF-Token` header) plus Origin checks on cookie-authenticated auth routes (`refresh`, `logout`, `logout-all`).

---

## 2. Owner Registration & Email Verification

1. `POST /api/v1/auth/register` validates Full Name, Email, Phone, Password policy, Confirm Password, and `acceptTerms: true` via Zod.
2. Email is normalized (`trim().toLowerCase()`) and checked for uniqueness.
3. Password is hashed using `bcrypt` (12 salt rounds).
4. Within a MongoDB transaction, a `User` is created with `accountStatus: 'PENDING_VERIFICATION'` and `emailVerified: false`, alongside a hashed `EmailVerificationToken` (`24h` TTL).
5. `emailService.sendEmailVerification()` sends the verification link (`EMAIL_PROVIDER=smtp`) or records a dev-only preview (`EMAIL_PROVIDER=preview` in non-production).
6. `POST /api/v1/auth/verify-email` validates the token hash, marks the user `ACTIVE` + `emailVerified: true`, sends a Welcome email, and issues the initial auth session.

---

## 3. Login & Workspace Selection

1. `POST /api/v1/auth/login` normalizes email, validates password via `bcrypt.compare`, verifies `accountStatus === 'ACTIVE'` and `emailVerified === true`.
2. Active `RestaurantMembership` records are loaded with populated `Restaurant` details:
   - `SUPER_ADMIN`: bypasses tenant membership and routes to `/super-admin/dashboard`.
   - `0` active memberships: sets `requiresOnboarding: true` and routes to `/onboarding/restaurant`.
   - `1` active membership: auto-selects that restaurant and routes by role (`/owner/dashboard`, `/kitchen/dashboard`, or `/staff/dashboard`).
   - `>1` active memberships: sets `requiresRestaurantSelection: true` and routes to `/select-restaurant`.

---

## 4. Refresh Token Rotation & Reuse Detection

Every `POST /api/v1/auth/refresh` call:
1. Validates the signed `sr_refresh_token` cookie, CSRF token, and JWT signature (`tokenType: 'refresh'`).
2. Looks up the SHA-256 `tokenHash` in `refreshSessions`.
3. **Reuse Detection**: If the token is missing or already has `revokedAt` set, **every active session sharing that `familyId` is immediately revoked** (`TOKEN_REUSE_DETECTED`), an audit log entry is written, cookies are cleared, and `401` is returned.
4. Otherwise, a fresh refresh token in the same `familyId` is issued, the previous session is marked `ROTATED`, and a new in-memory access token is returned.

On the frontend, `apiClient` uses a **single-flight `refreshPromise` mutex** so simultaneous `401` responses trigger only one `/auth/refresh` call, avoiding false reuse triggers.

---

## 5. Logout & Password Recovery

- `POST /api/v1/auth/logout`: Revokes current refresh session and clears cookies.
- `POST /api/v1/auth/logout-all`: Revokes all active refresh sessions for the user across all devices.
- `POST /api/v1/auth/forgot-password`: Always returns a generic `200` message to prevent email enumeration; generates a 1-hour hashed `PasswordResetToken` if an active account exists.
- `POST /api/v1/auth/reset-password`: Validates token, enforces password policy, updates `passwordHash`, invalidates the reset token, and revokes all active refresh sessions inside a transaction.
- `POST /api/v1/auth/change-password`: Verifies current password, updates hash, and revokes other active refresh sessions.
