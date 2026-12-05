# API Security Standards

## Request Pipeline (`backend/src/app.ts`)

`HTTP Request → Helmet → CORS Allowlist → X-Request-Id & Cache-Control → Cookie Parser → Body Parser (1 MB cap + rawBody) → NoSQL/Prototype Sanitizer → Gzip Compression → Request Logger → Rate Limiter → Route Auth → RBAC Permission → Zod Validation → Controller → Service → Centralized Error Handler`

## Key Controls Implemented

- **Strict Schema Validation**: Every route validates `body`, `query`, and `params` with `zod` (`validateRequest`), rejecting unknown fields where strict schemas apply and enforcing numeric bounds (e.g. non-negative prices, positive integer quantities).
- **NoSQL Injection & Mass Assignment Defense (`securityHardening.ts`)**: `sanitizeInputMiddleware` removes `$`-prefixed operators, dotted keys, and `__proto__`/`constructor`/`prototype` keys in-place; services map explicit validated properties rather than passing raw `req.body` into `.create()` / `.updateOne()`.
- **HTTP Timeouts & Payload Caps (`server.ts`, `app.ts`)**: `express.json({ limit: '1mb' })`, `requestTimeout = 30s`, `headersTimeout = 35s`, `keepAliveTimeout = 65s`.
- **Rate Limiting Tiers (`rateLimiter.ts`)**:
  - `authRateLimiter`: 25 req / 15 min per IP
  - `publicQrRateLimiter`: 120 req / 5 min per IP
  - `publicMenuRateLimiter`: 240 req / 5 min per IP
  - `publicOrderRateLimiter`: 90 req / 5 min per IP
  - `apiRateLimiter`: 300 req / 15 min per IP
- **Production Error Redaction (`errorHandler.ts`)**: Stack traces are suppressed when `NODE_ENV=production`; standardized `{ success, message, error: { code, details } }` payloads prevent DB or path leakage.
