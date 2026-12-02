# Smart Restaurant OS — Database Architecture

## 1. Engine & Connection Management

- **Database**: MongoDB Atlas
- **ODM**: Mongoose (TypeScript)
- **Configuration**: `backend/src/config/database.ts`

Connection lifecycle includes:
- Strict environment URI parsing (`MONGODB_URI`).
- Connection pooling (`maxPoolSize: 10`, `serverSelectionTimeoutMS: 5000`).
- Lifecycle event listeners (`connected`, `error`, `disconnected`).
- Graceful `SIGINT` / `SIGTERM` connection closing alongside the HTTP server.

---

## 2. Planned Collections (Phase 2+)

| Collection | Scope | Primary Purpose |
| :--- | :--- | :--- |
| `restaurants` | Platform | Tenant root entity (slug, timezone, currency, subscription plan, active status) |
| `users` | Platform / Tenant | Staff, owners, and super admins with hashed credentials (`bcrypt`) |
| `roles` | Tenant / Platform | Fine-grained RBAC permissions matrix |
| `tables` | Tenant (`restaurantId`) | Physical dining tables, zones, seat capacity, QR identifiers |
| `tableSessions` | Tenant (`restaurantId`) | Active dining sessions initiated when guests scan a table QR |
| `menuCategories` | Tenant (`restaurantId`) | Ordered menu groups (Starters, Mains, Drinks, Desserts) |
| `menuItems` | Tenant (`restaurantId`) | Dishes, pricing, dietary flags (veg/non-veg/vegan), prep time, images |
| `addons` | Tenant (`restaurantId`) | Modifiers, portion variants, and extra toppings linked to menu items |
| `orders` | Tenant (`restaurantId`) | Order header, `tableId`, `tableSessionId`, status, totals |
| `orderItems` | Tenant (`restaurantId`) | Individual line items, quantity, unit price snapshot, kitchen status |
| `serviceRequests` | Tenant (`restaurantId`) | Waiter call requests (water, bill, assistance) |
| `staffTasks` | Tenant (`restaurantId`) | Assigned floor tasks and completion tracking |
| `payments` | Tenant (`restaurantId`) | Payment transactions, gateway references, payment method, status |
| `reviews` | Tenant (`restaurantId`) | Customer ratings and dining feedback |
| `notifications` | Tenant (`restaurantId`) | Persistent alerts for owners, kitchen, and waiters |
| `wifiSettings` | Tenant (`restaurantId`) | Guest Wi-Fi SSID/password surfaced on customer table QR portals |
| `restaurantSettings` | Tenant (`restaurantId`) | Tax rates, service charge, opening hours, receipt templates |

---

## 3. Database & Schema Conventions

1. **Naming**:
   - Collection names use `camelCase` plural (matching Mongoose naming conventions above).
   - Fields use `camelCase` (`restaurantId`, `createdAt`, `updatedAt`).
2. **Timestamps & Soft Deletes**:
   - All schemas enable `{ timestamps: true }` for automatic `createdAt` and `updatedAt`.
   - Operational entities use `isActive` or `deletedAt` instead of destructive hard deletes where auditability is required.
3. **Money Precision**:
   - Monetary values will store integer minor units (e.g., cents/paise) or strictly rounded decimal types alongside restaurant ISO currency codes.
4. **Indexing Strategy**:
   - Every tenant-owned collection places `restaurantId` as the **leading field** in compound indexes:
     - `{ restaurantId: 1, status: 1, createdAt: -1 }` (orders)
     - `{ restaurantId: 1, categoryId: 1, sortOrder: 1 }` (menuItems)
     - `{ restaurantId: 1, tableNumber: 1 }` (unique per restaurant for tables)

---

## 4. Multi-Tenant Isolation Rules

1. **Mandatory Foreign Key**: Every document belonging to a restaurant must implement `BaseTenantDocument` (`restaurantId: Types.ObjectId`).
2. **Never Trust Client Tenant IDs**:
   - Authenticated routes obtain `restaurantId` exclusively from verified JWT claims (`req.auth.restaurantId`).
   - Guest QR routes resolve `restaurantId` server-side from verified QR/session tokens.
   - `SUPER_ADMIN` cross-tenant access requires explicit audit-logged administrative endpoints.
3. **Cross-Tenant Reference Validation**: Before linking child documents (e.g., adding a `menuItem` to an `order`), services must verify both documents share the exact same `restaurantId`.
