# Smart Restaurant OS — Security Architecture

## 1. Credential & Token Protection

- **Password Hashing**: `bcrypt` with 12 salt rounds (`backend/src/utils/password.ts`); `passwordHash` has `select: false` and is stripped in Mongoose `toJSON`/`toObject` transforms.
- **Password Policy**: Minimum 8 characters requiring uppercase, lowercase, numeric, and special characters.
- **Hashed Opaque Tokens**: Email verification tokens, password reset tokens, staff invitation tokens, and refresh session tokens are hashed with SHA-256 (`backend/src/utils/crypto.ts`) before database storage.
- **No `localStorage` Tokens**: Frontend holds the short-lived access token in memory (`useAuthStore`) and relies on `HttpOnly` signed cookies (`sr_refresh_token`) for renewal.

---

## 2. Transport, Cookie, CORS & CSRF Defenses

- **Helmet**: Security HTTP headers applied globally.
- **Strict CORS**: Explicit origin allowlist via `CLIENT_URL` with `credentials: true`; wildcard `*` origins are rejected during env validation.
- **Cookies**: `httpOnly: true`, `signed: true` via `COOKIE_SECRET`, `secure: true` in production, `sameSite: 'none'` in cross-origin production or `'lax'` in local development.
- **CSRF Defense**: Cookie-authenticated auth endpoints (`refresh`, `logout`, `logout-all`) enforce `verifyCsrfProtection` (checking `Origin` against `CLIENT_ORIGINS` and matching the `sr_csrf_token` double-submit cookie against the `X-CSRF-Token` header).

---

## 3. Input Validation, Injection & Abuse Prevention

- **NoSQL Injection Guard**: `validateRequest` recursively strips `$`-prefixed and dotted object keys (`sanitizeNoSqlPayload`) prior to Zod schema validation.
- **ObjectId Validation**: `assertValidObjectId` rejects malformed IDs cleanly (`400 INVALID_IDENTIFIER`).
- **Rate Limiting**: Global `/api` rate limiter plus stricter IP-based `authRateLimiter` on login, register, verification, password reset, and invitation acceptance (avoiding per-account lockout DoS).
- **Non-Enumeration**: Login failures and `forgot-password` responses use generic messages.

---

## 4. Audit Logging (`AuditLog`)

Security-sensitive events are persisted in `auditLogs` (`backend/src/services/audit.service.ts`):
- `user.registered`, `user.email_verified`
- `auth.login_succeeded`, `auth.login_failed`, `auth.logout`, `auth.logout_all`, `auth.refresh_reuse_detected`
- `auth.password_reset_requested`, `auth.password_reset_completed`, `auth.password_changed`
- `restaurant.onboarded`, `restaurant.updated`
- `staff.invitation_created`, `staff.invitation_accepted`, `staff.invitation_resent`, `staff.invitation_revoked`, `staff.role_changed`, `staff.membership_suspended`
- `admin.super_admin_bootstrapped`, `admin.restaurant_suspended`, `admin.restaurant_status_updated`, `admin.user_status_updated`

Audit metadata explicitly redacts/strips password, token, secret, authorization, and cookie fields.

---

## 5. Table QR Token Security (Phase 3)

- **CSPRNG Token Generation**: Table QR tokens use `crypto.randomBytes(24).toString('base64url')` (`generateUrlSafeQrToken` in `backend/src/utils/crypto.ts`).
- **No Plaintext Storage**: `tables` stores only `qrToken` (SHA-256 hex digest with a unique index) plus `qrTokenCiphertext` (AES-256-GCM encrypted using a key derived from `COOKIE_SECRET`, `select: false`, stripped from JSON serialization).
- **QR Rotation**: Regenerating a table QR generates a fresh token, replaces the hash and ciphertext, increments `qrVersion`, and immediately invalidates previously printed QR URLs.
- **Public Endpoint Isolation & Rate Limiting**: `GET /api/v1/public/qr/:token` uses `publicQrRateLimiter`, verifies the SHA-256 hash using `timingSafeEqualHex`, confirms restaurant and table active status, and projects ONLY public-safe fields (`restaurant.displayName`, `slug`, `logo`, `coverImage`, `restaurantType`, `description`, `address`, `branding`, `table.tableNumber/displayName/capacity/floor/qrVersion`, and `settings.qrOrderingReady/showRestaurantName/showTableNumber`). Owner, staff, session, and internal identifiers are never returned.

---

## 6. Operational, Payment & SaaS Security

- **Guest Wi-Fi Encryption**: Guest Wi-Fi passwords in `WiFiSettings` are AES-256-GCM encrypted (`encryptValue` / `decryptValue`) and retrieved only with valid restaurant + table QR verification.
- **Cryptographic Payment Integrity**: Online gateways (Razorpay/Cashfree) verify HMAC-SHA256 client payment signatures and raw-body webhook signatures with event-ID deduplication (`processedWebhookEventIds`) preventing replay double-crediting. Missing gateway credentials fail closed with `503 PAYMENT_PROVIDER_UNCONFIGURED`.
- **Safe Session Closure & Audited Overrides**: Active dining sessions with unresolved kitchen tickets or unpaid bills cannot be closed accidentally (`409`); manager/staff `forceOverride` actions require notes and write immutable `table.session_force_closed` audit logs.
- **SaaS Subscription Governance**: Resource quota enforcement (`STAFF`, `TABLES`, `MENU_ITEMS`) runs server-side while expired plans always preserve read access to historical orders, bills, analytics, and audit records.
