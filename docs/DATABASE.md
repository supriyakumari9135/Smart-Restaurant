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

## 2. Implemented & Planned Collections

| Collection | Scope | Primary Purpose |
| :--- | :--- | :--- |
| `restaurants` | Platform | Tenant root entity (slug, profile, address, businessInfo, operatingHours, branding, subscription) |
| `restaurantSettings` | Tenant (`restaurantId`) | General, dining (capacity, reservations, QR readiness, expiry), QR print settings, notification prefs |
| `users` | Platform | Platform-wide identity records (`passwordHash` excluded by default) |
| `restaurantMemberships` | Tenant (`restaurantId`) | User-to-restaurant link, role (`OWNER`, `MANAGER`, `KITCHEN`, `WAITER`), custom permissions |
| `refreshTokens` | User / Tenant | Hashed rotating refresh tokens and family reuse-detection state |
| `staffInvitations` | Tenant (`restaurantId`) | Hashed single-use staff invite records |
| `auditLogs` | Platform / Tenant | Security & operational audit trail |
| `diningSections` | Tenant (`restaurantId`) | Dining floor zones with unique normalized names per restaurant |
| `tables` | Tenant (`restaurantId`) | Physical dining tables, seat capacity, 8-state status, hashed `qrToken`, encrypted `qrTokenCiphertext`, `qrVersion` |
| `tableSessions` | Tenant (`restaurantId`) | Active/closed/expired dining sessions initiated for seated guests |
| `reservations` | Tenant (`restaurantId`) | Scheduled table reservations with party size, timestamp, and lifecycle status |
| `tableActivityLogs` | Tenant (`restaurantId`) | Per-table operational audit history (status changes, sessions, QR rotation) |
| `menuCategories` | Tenant (`restaurantId`) | Category hierarchy with unique `{ restaurantId, slug }`, ordering, active/published flags |
| `menuItems` | Tenant (`restaurantId`) | Dishes, numeric prices, veg/non-veg/egg type, prep time, images, addon refs, availability audit |
| `addonGroups` | Tenant (`restaurantId`) | Reusable SINGLE/MULTIPLE customization groups with min/max selection validation |
| `addonOptions` | Tenant (`restaurantId`) | Group-owned modifier options with non-negative pricing and availability toggles |
| `menuSettings` | Tenant (`restaurantId`) | Restaurant OPEN/CLOSED, pause orders, busy mode prep buffer, dine-in, menu publish flags |
| `menuImages` | Tenant (`restaurantId`) | Tenant-tracked food/category image metadata preventing cross-tenant asset deletion |
| `orders` | Tenant (`restaurantId`) | Dine-in orders with atomic `orderNumber`, immutable item/addon price snapshots, minor-unit totals, hashed `orderAccessTokenHash`, and unique `idempotencyKey` |
| `orderCounters` | Tenant (`restaurantId`) | Per-restaurant yearly atomic sequence counter (`{ restaurantId, year }`) |
| `serviceRequests` | Tenant (`restaurantId`) | Guest QR service calls (`CALL_WAITER`, `WATER`, `CUTLERY`, `BILL`) with status & assignee |
| `staffTasks` | Tenant (`restaurantId`) | Operational waiter/cleaning/service shift tasks |
| `wifiSettings` | Tenant (`restaurantId`) | AES-256-GCM encrypted guest Wi-Fi password and SSID config |
| `bills` | Tenant (`restaurantId`) | Aggregated immutable session invoices (`BILL-YYYY-0001`) with integer minor-unit totals |
| `billCounters` | Tenant (`restaurantId`) | Per-restaurant yearly atomic bill sequence counter |
| `payments` | Tenant (`restaurantId`) | Cash counter & verified online gateway payment intents, webhook event IDs & refunds |
| `reviews` | Tenant (`restaurantId`) | Session-unique guest ratings, comments, and owner replies |
| `notifications` | Tenant (`restaurantId`) | Role-targeted operational inbox alerts (`ORDER`, `SERVICE_REQUEST`, `PAYMENT`, `REVIEW`) |
| `subscriptionPlans` | Platform | SaaS subscription tiers (`TRIAL`, `STARTER`, `GROWTH`, `ENTERPRISE`) and quota limits |
| `subscriptions` | Tenant (`restaurantId`) | Per-restaurant active/trial/grace/expired subscription status & renewal windows |
| `platformSettings` | Platform | Global SaaS defaults (`defaultTrialDays`, `gracePeriodDays`, registration & maintenance flags) |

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
