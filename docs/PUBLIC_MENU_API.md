# Smart Restaurant OS — Public Menu API & Realtime Sync

## Read-Only Public Endpoints (`/api/v1/public`)

All endpoints enforce `publicMenuRateLimiter`, verify the restaurant is `ACTIVE` and `menuPublished === true`, and strip all internal/private data:

- `GET /api/v1/public/restaurants/:slug/menu`
  - Query params: `categoryId`, `search`, `dietaryType` (`VEG | NON_VEG | EGG`), `page`, `limit`
  - Returns safe restaurant branding, `availability` state, active published categories, published dishes (with resolved active customization groups/options and adjusted busy-mode prep time), and pagination metadata.
- `GET /api/v1/public/restaurants/:slug/menu/categories`
  - Returns active published categories sorted by `displayOrder`.
- `GET /api/v1/public/restaurants/:slug/menu/items/:itemId`
  - Returns a single published dish whose parent category is active and published.
- `GET /api/v1/public/restaurants/:slug/menu/availability`
  - Returns the public-safe availability payload (`restaurantStatus`, `ordersPaused`, `pauseReason`, `busyMode`, `dineInEnabled`, `menuPublished`, `estimatedPreparationTime`, `canAcceptOrders`).

## Caching & Invalidation

`menuCacheService` caches public menu payloads for a short 15-second TTL keyed by restaurant slug and query filters, and is explicitly invalidated on every category, food item, add-on, or availability mutation so sold-out updates take effect immediately.

## Socket.IO Events & Tenant Rooms

- **Authenticated Room**: `restaurant:<restaurantId>` (auto-joined after JWT + active `RestaurantMembership` check; cross-tenant `room:join` rejected with `FORBIDDEN_ROOM`).
- **Public Room**: `public:menu:<slug>` (read-only sanitized menu & availability notifications).
- **Phase 4 Events**:
  - `menu:category_created`, `menu:category_updated`, `menu:category_deleted`
  - `menu:item_created`, `menu:item_updated`, `menu:item_deleted`, `menu:item_availability_changed`, `menu:item_published`
  - `restaurant:availability_changed`, `restaurant:orders_paused`, `restaurant:busy_mode_changed`, `restaurant:dine_in_changed`
