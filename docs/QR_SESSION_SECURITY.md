# QR Code & Dining Session Security

## Permanent QR Architecture

1. **High-Entropy Hashed QR Tokens (`tables.service.ts`, `orders.service.ts`)**:
   - Each table holds one permanent URL-safe QR token whose SHA-256 digest (`qrToken`) is stored in MongoDB alongside `qrVersion`.
   - Public QR resolution (`GET /api/v1/public/restaurants/:slug/qr/:qrToken`) uses `timingSafeEqualHex()` against the hashed token and enforces `table.isActive === true` and `restaurant.status === 'ACTIVE'`.
   - Owners/Managers can rotate/revoke compromised table QRs via `POST /api/v1/tables/:id/qr/regenerate` (incrementing `qrVersion` and immediately invalidating the prior QR).

2. **Session Isolation Rules**:
   - A permanent table QR never equals a permanent customer session.
   - `resolvePublicQrForOrdering` queries active `TableSession` documents scoped to `(restaurantId, tableId, status: 'ACTIVE')`, automatically expiring stale sessions in bulk (`TableSession.updateMany`).
   - Orders (`POST /api/v1/public/restaurants/:slug/orders`), service requests, bill views, and reviews require a valid non-expired `ACTIVE` `TableSession`.
   - `resolvePublicQrForOrdering` returns `session.sessionId`; the frontend cart store (`customer-cart-store.ts` `syncSession`) automatically clears prior cart entries and order tokens whenever `sessionId` changes or expires so new guests never inherit a previous customer's cart on the same table QR.
   - Order tracking uses an unguessable encrypted/hashed `orderAccessToken` (`orderAccessTokenHash` unique index), preventing sequential `orderNumber` enumeration.

3. **Data Minimization**:
   - Public QR/menu endpoints never return staff details, internal notes, raw database credentials, or another session's customer phone/orders.
