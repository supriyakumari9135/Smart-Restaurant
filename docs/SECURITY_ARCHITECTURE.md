# Smart Restaurant OS — Security Architecture

## Defense-in-Depth Overview

Smart Restaurant OS implements layered security controls across Browser/CDN, Next.js Frontend, Express API Gateway, Domain Services, MongoDB Atlas, and Socket.IO Realtime Channels:

1. **Transport & Browser Layer**:
   - Next.js `headers()` (`frontend/next.config.ts`) enforces `Content-Security-Policy` (`frame-ancestors 'none'`, `object-src 'none'`, restricted `script-src`/`connect-src`/`img-src`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security`.
   - `poweredByHeader: false` on Next.js and `helmet()` on Express suppress server fingerprints.

2. **Edge Request Processing (`backend/src/app.ts`)**:
   - Strict CORS allowlist (`config/cors.ts`) with `credentials: true` — no wildcard origins.
   - `requestContextMiddleware` assigns `X-Request-Id` and sets `Cache-Control: no-store` for private APIs.
   - `express.json({ limit: '1mb' })` + `rawBody` capture for cryptographic webhook HMAC validation.
   - `sanitizeInputMiddleware` recursively strips `$`-prefixed operators, dotted keys, and prototype-pollution keys across `body`, `query`, and `params`.
   - Route-specific `express-rate-limit` tiers (`authRateLimiter`, `publicQrRateLimiter`, `publicMenuRateLimiter`, `publicOrderRateLimiter`, `apiRateLimiter`).

3. **Identity, Authorization & Multi-Tenancy**:
   - **Authentication (`auth.middleware.ts`)**: Short-lived `HS256` JWT access tokens (`issuer: 'smart-restaurant-os'`, `audience: 'smart-restaurant-os-api'`) kept solely in frontend memory (`useAuthStore`), paired with `HttpOnly`, `Signed`, `SameSite` refresh cookies + double-submit CSRF validation (`csrf.middleware.ts`).
   - **RBAC (`permissions.ts`)**: Server-derived permissions resolved from active `RestaurantMembership` (never trusted from client payloads).
   - **Tenant Isolation (`scopeByTenant`)**: Every restaurant-owned query scopes explicitly by `req.tenant.restaurantId`.

4. **Business & Financial Integrity**:
   - **Orders (`orderPricing.service.ts`)**: Server-side price lookups, variant/add-on validation, minor-unit integer arithmetic, idempotency keys with request fingerprinting, and immutable item/variant/tax snapshots.
   - **Payments (`paymentProvider.service.ts`, `payments.service.ts`)**: Backend order creation, constant-time HMAC signature checks (`timingSafeEqualHex` / `crypto.timingSafeEqual`), webhook event deduplication, and atomic Mongoose transactions.
