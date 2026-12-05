# Multi-Tenant Isolation Architecture

Smart Restaurant OS hosts multiple restaurants inside a shared MongoDB Atlas cluster using strict application-layer tenant enforcement.

## Isolation Guarantees

1. **Server-Derived Tenant Context (`resolveTenantContext`)**:
   - The active `restaurantId` is resolved strictly from authenticated `RestaurantMembership` (`userId` + `restaurantId`, `status: 'ACTIVE'`).
   - Client-supplied `restaurantId` query/body fields are ignored or overwritten with `req.tenant.restaurantId`.
2. **Consistent Query Scoping (`scopeByTenant`)**:
   - All tenant-owned collections (`MenuCategory`, `MenuItem`, `AddonGroup`, `AddonOption`, `Table`, `DiningSection`, `TableSession`, `Order`, `Bill`, `Payment`, `ServiceRequest`, `StaffTask`, `Review`, `Notification`, `MenuImage`, `WiFiSettings`) filter every read, update, and delete by `{ restaurantId }`.
3. **Cross-Reference Ownership Checks**:
   - Creating or updating a `MenuItem` validates that `categoryId` and all `addonGroupIds` belong to the same `restaurantId`.
   - Uploading/deleting images verifies `MenuImage.restaurantId` ownership and scopes Cloudinary folders to `smart-restaurant-os/<restaurantId>/...`.
4. **Cache & Realtime Room Isolation**:
   - `menuCacheService` prefixes keys with `restaurantId` / `slug` and indexes keys per `restaurantId` for targeted invalidation.
   - Socket.IO rooms (`restaurant:<id>`, `restaurant:<id>:kitchen`, `restaurant:<id>:waiters`) verify membership before `socket.join()`.
5. **Automated Multi-Tenant Tests**:
   - Verified in `backend/tests/multiTenant.test.ts` and `backend/tests/security.test.ts` (cross-restaurant order/menu/table/analytics/payment/header-spoof isolation).
