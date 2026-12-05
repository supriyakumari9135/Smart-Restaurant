# Socket.IO Realtime Security

## Controls (`backend/src/config/socket.ts`, `backend/src/sockets/index.ts`, `frontend/src/hooks/*`)

1. **Connection Authentication & Bounds**:
   - Staff connections validate Bearer JWT (`verifyAccessToken`) on handshake, verify active user status (`emailVerified && accountStatus === 'ACTIVE'`), and resolve `RestaurantMembership` permissions server-side.
   - Configured transport bounds: `pingTimeout: 20_000`, `pingInterval: 25_000`, `maxHttpBufferSize: 1e6` (1 MB).

2. **Room Authorization**:
   - `restaurant:<id>`, `restaurant:<id>:kitchen`, and `restaurant:<id>:waiters` rooms enforce matching `authCtx.restaurantId === targetRestaurantId` and required RBAC permissions (`KITCHEN_READ` / `STAFF_READ`) before `socket.join()`.
   - `public:menu:<slug>` validates an active public restaurant record.
   - `public:order:<slug>:<token>` verifies the hashed `orderAccessTokenHash` against MongoDB with `timingSafeEqualHex()` and joins an internal hashed room name (never exposing the raw token as a room identifier).
   - Unknown room formats return `INVALID_ROOM` and are denied by default.

3. **Persistence & Reconnect Integrity**:
   - Socket.IO emissions (`realtimeService`) occur **only after** database writes succeed; Socket delivery is never relied on as the source of truth.
   - Frontend hooks (`use-operations-socket.ts`, `use-kitchen-socket.ts`, `use-menu-socket.ts`, `use-order-tracking-socket.ts`) detach listeners via `socket.off()` on cleanup and invalidate TanStack Query caches on reconnect.
