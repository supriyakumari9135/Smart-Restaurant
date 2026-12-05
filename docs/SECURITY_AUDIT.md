# Smart Restaurant OS — Security Audit Report

> **Assessment Basis**: Direct static inspection of `backend/`, `frontend/`, dependencies (`npm audit`), and automated Vitest security/integration test verification against OWASP ASVS, OWASP Top 10, and OWASP API Security Top 10.
> **Disclaimer**: No production-environment claim of "100% security" is made; this document records concrete vulnerabilities identified, remediations implemented in code, and remaining operational risks.

---

## Summary of Audited Findings

| ID | Vulnerability / Gap | Affected File(s) | Severity | Impact | Implementation Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **AUD-01** | Missing JWT `algorithm`, `issuer`, and `audience` pinning | `backend/src/utils/jwt.ts` | **High** | Weakens protection against algorithm-confusion (`alg: none`), cross-service token replay, or mismatched signing algorithms. | **Fixed** — Pinned `HS256`, `issuer: 'smart-restaurant-os'`, and `audience: 'smart-restaurant-os-api'` in `signAccessToken`, `signRefreshToken`, `verifyAccessToken`, and `verifyRefreshToken`. |
| **AUD-02** | `REJECTED` account status not explicitly checked in `authenticate` middleware | `backend/src/middleware/auth.middleware.ts` | **Medium** | Rejected registration accounts relied solely on `!emailVerified`; explicit `REJECTED` status guard improves defense-in-depth and audit error codes. | **Fixed** — Enforced `ACCOUNT_REJECTED` check before permitting access. |
| **AUD-03** | SSRF & SVG Stored-XSS risk in restaurant asset URI handler | `backend/src/services/media.service.ts` (`uploadRestaurantAsset`) | **High** | Arbitrary `http://`, internal metadata IPs (`169.254.169.254`), or `data:image/svg+xml` payloads could be uploaded to Cloudinary or stored in fallback mode. | **Fixed** — Added `assertSafeAssetSource()` blocking SVG/script data URIs, loopback/private CIDRs, and non-HTTPS remote URLs. |
| **AUD-04** | Shared `localStorage` cart across rotated/new sessions on permanent table QR | `backend/src/modules/orders/orders.service.ts`, `frontend/src/stores/customer-cart-store.ts` | **Medium** | New guests scanning a permanent table QR on a previously used device could inherit stale cart items or `lastOrderAccessToken` from a closed session. | **Fixed** — Exposed `sessionId` from `resolvePublicQrForOrdering` and added `syncSession()` to clear stale carts/tokens whenever `sessionId` changes or expires. |
| **AUD-05** | Missing recursive NoSQL `$`-operator and prototype-pollution sanitizer | `backend/src/middleware/securityHardening.ts`, `backend/src/app.ts` | **Medium** | Non-strict endpoints or deeply nested payloads could carry `$gt`/`$ne`/dotted keys or `__proto__`. | **Fixed** — Added in-place `sanitizeInputMiddleware` across `req.body`, `req.query`, and `req.params`. |
| **AUD-06** | Missing HTTP browser security headers & Content-Security-Policy in Next.js | `frontend/next.config.ts` | **Medium** | Missing CSP (`frame-ancestors`, `object-src`), `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`. | **Fixed** — Configured production `headers()` on all Next.js routes compatible with Razorpay/Cashfree SDKs and Socket.IO. |
| **AUD-07** | Backslash / encoded-slash open redirect variants in login `next` parameter | `frontend/src/components/auth/role-login-form.tsx` | **Low** | Crafted `?next=/\evil.com` or `%2f` strings could bypass naive `//` prefix checks in certain user agents. | **Fixed** — Enforced `/^\/(?![/\\])/` plus rejection of `\\`, `://`, and `%2f`. |
| **AUD-08** | Missing `pingTimeout`/`maxHttpBufferSize` caps on Socket.IO server | `backend/src/config/socket.ts` | **Low** | Unbounded socket buffer sizes and stale half-open connections increase memory exposure. | **Fixed** — Configured `pingTimeout: 20_000`, `pingInterval: 25_000`, and `maxHttpBufferSize: 1e6`. |
| **AUD-09** | `nodemailer@6.10.0` advisory (`GHSA-...` high severity) | `backend/package.json` (`node_modules/nodemailer`) | **High (Dependency)** | Upstream addressparser/SMTP advisories; automated upgrade requires breaking major `10.6.3`. | **Documented / Mitigated** — Application never passes untrusted `raw` options or arbitrary recipient header arrays; scheduled for controlled major upgrade & regression testing. |
| **AUD-10** | Transitive `ws` advisory via `socket.io-client` (`GHSA-37g9-w4hg-h9qr`) | `frontend/package.json` (`node_modules/ws`) | **High (Dependency)** | Memory exhaustion DoS via unbounded pong frames; upstream fix flagged as breaking by `npm audit`. | **Documented / Mitigated** — Protected at reverse proxy / connection limits; schedule `socket.io-client` upgrade testing. |

---

## Remaining Risks & Operational Controls Required

1. **In-Memory Rate Limiting & Caching**: `express-rate-limit` and `menuCacheService` run in Node process memory. Multi-instance horizontal scaling requires backing both with Redis.
2. **TLS Termination & Nginx Proxy**: HTTPS enforcement (`HSTS`), IP forwarding (`X-Forwarded-For` with Express `trust proxy = 1`), and WebSocket timeouts must be enforced at the production Nginx/load-balancer layer (see `docs/DEPLOYMENT_SECURITY.md`).
3. **Production Secret Provisioning**: `.env` files are excluded via `.gitignore` (verified via `git ls-files`); production deployments must inject unique 32+ char `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`, least-privilege MongoDB Atlas credentials, and live Razorpay/Cashfree/Cloudinary secrets via a secret manager.
