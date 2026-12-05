# Authentication Security

## Role Authentication Flows

- **Protected Roles**: `SUPER_ADMIN`, `OWNER`, `MANAGER`, `KITCHEN`, `WAITER`.
- **Password Storage**: Hashed with `bcrypt` (`passwordHash` marked `select: false` in `user.model.ts` and excluded in `toJSON` / `toObject` transforms).
- **Manual Admin Approval + Legacy Verification**:
  - Self-registered owners receive a unique `registrationTrackingId` (`TRK-YYYYMMDD-XXXXXX`) with `accountStatus: 'PENDING_VERIFICATION'` and `adminReviewStatus: 'UNDER_REVIEW'`.
  - Sign-in attempts while `UNDER_REVIEW` or `REJECTED` are blocked (`403 ACCOUNT_UNDER_REVIEW` / `403 ACCOUNT_REJECTED`).
  - Super Admin approval via `PATCH /api/v1/admin/users/:id/review` sets `accountStatus: 'ACTIVE'`, `emailVerified: true`, and `adminReviewStatus: 'APPROVED'`.
  - Invited staff accounts are created/activated via cryptographically random single-use hashed invitation tokens.

## Token & Session Lifecycle (`backend/src/utils/jwt.ts`, `backend/src/modules/auth/auth.service.ts`)

1. **Access Token**:
   - Short-lived JWT (`JWT_ACCESS_EXPIRES_IN`, default `15m`) pinned to `HS256`, `iss: 'smart-restaurant-os'`, `aud: 'smart-restaurant-os-api'`, and `tokenType: 'access'`.
   - Stored strictly in client memory (`useAuthStore`), never persisted in `localStorage`.
2. **Refresh Token & Reuse Detection**:
   - Stored in `HttpOnly`, `Signed` cookie (`sr_refresh_token`) scoped to `/api/v1/auth` with `SameSite` (`none` in HTTPS production, `lax` locally).
   - SHA-256 token hashes stored in `RefreshSession` with `familyId` and TTL auto-expiry index.
   - Every `/auth/refresh` rotates the token; presenting a previously rotated/revoked token revokes the entire `familyId` immediately.
3. **CSRF Protection (`backend/src/middleware/csrf.middleware.ts`)**:
   - Cookie-authenticated routes (`/refresh`, `/logout`, `/logout-all`) verify `Origin` against `CLIENT_ORIGINS` and validate the `sr_csrf_token` double-submit cookie against `X-CSRF-Token`.
4. **Account Status Enforcement**:
   - Both `login` and `authenticate` middleware reject `SUSPENDED`, `DISABLED`, `REJECTED`, and `PENDING_VERIFICATION` users on every request.
   - Password reset uses single-use hashed tokens (`PasswordResetToken`) with expiry TTL and revokes existing refresh sessions on reset.
5. **Security Audit Events**:
   - Logged via `auditService.record` (`user.registered`, `auth.login_failed`, `auth.login_succeeded`, `auth.refresh_reused`, `auth.logout_all`, `auth.password_reset`, `admin.user_registration_approved/rejected`).
