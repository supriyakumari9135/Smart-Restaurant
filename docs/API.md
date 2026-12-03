# Smart Restaurant OS — API Documentation

## 1. Base URL & Versioning

- **Development Base URL**: `http://localhost:5000/api/v1`
- **API Versioning**: URI path versioning (`/api/v1/...`)

All JSON endpoints accept and return `application/json`.

---

## 2. Standard Response Envelope

### Success Response

```json
{
  "success": true,
  "message": "Descriptive success message",
  "data": {}
}
```

### Paginated Response (Phase 2+)

```json
{
  "success": true,
  "message": "Items fetched successfully",
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 140,
    "totalPages": 7
  }
}
```

### Error Response

```json
{
  "success": false,
  "message": "Human-readable error summary",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": [
      {
        "field": "email",
        "message": "Invalid email address"
      }
    ]
  }
}
```

---

## 3. Centralized Error Handling

`backend/src/middleware/errorHandler.ts` maps all errors into consistent envelopes:
- `AppError` (operational errors with explicit HTTP status & error code)
- `ZodError` (HTTP `400`, formatted field-level validation issues)
- Mongoose `CastError` / `ValidationError` / duplicate key `11000` (HTTP `400` / `409`)
- Express JSON syntax errors (HTTP `400`)
- Unhandled exceptions (HTTP `500`, sanitized message without stack traces in production)

Unknown routes fall through to `notFoundHandler` (`404 Not Found`).

---

## 4. Phase 1 Endpoints

### `GET /api/v1/health`

Verifies API availability, runtime environment, and database connection state.

**Example Response (`200 OK`)**:

```json
{
  "success": true,
  "message": "Smart Restaurant OS API is running",
  "environment": "development",
  "timestamp": "2026-12-02T18:30:00.000Z",
  "database": {
    "status": "not_configured"
  }
}
```

Possible `database.status` values:
- `"connected"` — Mongoose connected to MongoDB Atlas
- `"connecting"` — Connection in progress
- `"disconnected"` — Configured URI currently disconnected
- `"not_configured"` — `MONGODB_URI` is not set in local development environment

---

## 5. Planned Module Routes (Phase 2+)

| Prefix | Module | Responsibility |
| :--- | :--- | :--- |
| `/api/v1/health` | `health` | Service & MongoDB connection check (Phase 1) |
| `/api/v1/auth` | `auth` | Registration, login, rotating refresh cookies, email verification, password reset (Phase 2) |
| `/api/v1/users` | `users` | User profile, staff team roster, invitations, roles (Phase 2) |
| `/api/v1/admin` | `admin` | Super Admin tenant & user governance (Phase 2) |
| `/api/v1/restaurants` | `restaurants` | Tenant profile, operating hours, branding media upload, settings (Phase 3) |
| `/api/v1/dining-sections` | `dining-sections` | Floor & dining zone CRUD with table reassignment on delete (Phase 3) |
| `/api/v1/tables` | `tables` | Tables CRUD, bulk creation, sessions, reservations, activity history, QR export & rotation (Phase 3) |
| `/api/v1/menu` | `menu` | Categories, food items, images, add-on groups/options, availability settings & preview (Phase 4) |
| `/api/v1/public` | `public` | Rate-limited public QR lookup & read-only restaurant menu APIs (Phase 3-4) |
| `/api/v1/orders` | `orders` | Planned Phase 5+: Order creation and status updates |
| `/api/v1/kitchen` | `kitchen` | Planned Future: KDS ticket workflows |
| `/api/v1/staff` | `staff` | Planned Future: Waiter tasks and service requests |
| `/api/v1/billing` | `billing` | Planned Future: Bills, splits, tax breakdown |
| `/api/v1/payments` | `payments` | Planned Future: Payment intents and webhooks |
| `/api/v1/analytics` | `analytics` | Planned Future: Sales & operational metrics |

---

## 6. Phase 3 Endpoints

### Restaurants (`/api/v1/restaurants`)
- `GET /api/v1/restaurants/profile` — Fetch active restaurant full profile (`restaurant:read`)
- `PATCH /api/v1/restaurants/profile` — Update basic info, address, business info, operating hours, and branding (`restaurant:update`)
- `POST /api/v1/restaurants/branding/media` — Upload logo or cover image via Cloudinary or local SVG placeholder fallback (`restaurant:update`)
- `GET /api/v1/restaurants/settings` — Fetch restaurant general, dining, QR, and notification settings (`restaurant:read`)
- `PATCH /api/v1/restaurants/settings` — Update restaurant settings (`restaurant:settings:update`)

### Dining Sections (`/api/v1/dining-sections`)
- `GET /api/v1/dining-sections` — List dining sections with total and active table counts (`sections:read`)
- `POST /api/v1/dining-sections` — Create a dining section (`sections:manage`)
- `PATCH /api/v1/dining-sections/:id` — Update dining section properties or active toggle (`sections:manage`)
- `DELETE /api/v1/dining-sections/:id` — Delete section (optional `?reassignSectionId=<id>` when active tables exist) (`sections:manage`)

### Tables, Sessions, Reservations & QR (`/api/v1/tables`)
- `GET /api/v1/tables` — List restaurant tables with search, floor, section, status, active filters (`tables:read`)
- `GET /api/v1/tables/floors` — Floor-level summary counts (`tables:read`)
- `POST /api/v1/tables` — Create single table with automatic QR issuance (`tables:create`)
- `POST /api/v1/tables/bulk` — Bulk create numbered tables without overwriting existing numbers (`tables:create`)
- `GET /api/v1/tables/sessions/active` — List active dining sessions (`tables:read`)
- `GET /api/v1/tables/reservations` — List paginated reservations (`tables:read`)
- `PATCH /api/v1/tables/reservations/:reservationId/status` — Transition reservation status (`reservations:manage`)
- `GET /api/v1/tables/qr` — List tables with QR preview DataURLs & URLs (`qr:manage`)
- `GET /api/v1/tables/:id` — Get table details, active session, upcoming reservations, and activity history (`tables:read`)
- `PATCH /api/v1/tables/:id` — Update table configuration (`tables:update`)
- `PATCH /api/v1/tables/:id/status` — Update table status across 8 states (`tables:update`)
- `DELETE /api/v1/tables/:id` — Delete unused table or safely deactivate table with history (`tables:delete`)
- `POST /api/v1/tables/:id/sessions/open` — Open dining session (`sessions:manage`)
- `POST /api/v1/tables/:id/sessions/:sessionId/close` — Close dining session and transition table to `CLEANING` or `AVAILABLE` (`sessions:manage`)
- `POST /api/v1/tables/:id/reservations` — Create reservation for table (`reservations:manage`)
- `GET /api/v1/tables/:id/qr/download?format=png|svg` — Download QR image binary (`qr:manage`)
- `POST /api/v1/tables/:id/qr/regenerate` — Rotate QR token, increment `qrVersion`, invalidate old token (`qr:manage`)

### Public Guest QR & Public Menu (`/api/v1/public`)
- `GET /api/v1/public/qr/:token` — Rate-limited unauthenticated endpoint returning only public-safe restaurant branding, address, table number/capacity/floor, and QR readiness flags (`404` if invalid, rotated, or inactive)
- `GET /api/v1/public/restaurants/:slug/menu` — Rate-limited read-only public menu (supports `categoryId`, `search`, `dietaryType`, `page`, `limit`)
- `GET /api/v1/public/restaurants/:slug/menu/categories` — Active published categories sorted by `displayOrder`
- `GET /api/v1/public/restaurants/:slug/menu/items/:itemId` — Single published dish with active customization options
- `GET /api/v1/public/restaurants/:slug/menu/availability` — Authoritative public-safe availability (`restaurantStatus`, `ordersPaused`, `busyMode`, `dineInEnabled`, `menuPublished`, `estimatedPreparationTime`, `canAcceptOrders`)
- `GET /api/v1/public/restaurants/:slug/qr/:qrToken` — Resolve restaurant, table, active session validity, and ordering readiness (`publicQrRateLimiter`)
- `POST /api/v1/public/restaurants/:slug/orders` — Validate QR/session/availability/addons, recompute minor-unit prices server-side, enforce idempotency (`idempotencyKey`), generate atomic `ORD-YYYY-0001`, store immutable snapshot, return `orderAccessToken` (`publicOrderRateLimiter`)
- `GET /api/v1/public/restaurants/:slug/orders/:orderAccessToken` — Rate-limited customer tracking endpoint verifying hashed `orderAccessToken` in constant time (`publicOrderRateLimiter`)

---

## 7. Phase 4 Menu Endpoints (`/api/v1/menu`)

- **Categories**: `GET/POST /categories`, `GET/PUT/DELETE /categories/:id`, `PATCH /categories/:id/status`, `PATCH /categories/reorder`
- **Food Items**: `GET/POST /items`, `GET/PUT/DELETE /items/:id`, `POST /items/:id/duplicate`, `PATCH /items/:id/availability`, `PATCH /items/:id/publish`, `PATCH /items/:id/featured`, `PATCH /items/:id/bestseller`
- **Images**: `GET /images/signature`, `GET /images`, `POST /images/upload`, `DELETE /images/:imageId`
- **Addon Groups & Options**: `GET/POST /addon-groups`, `GET/PUT/DELETE /addon-groups/:id`, `POST /addon-groups/:groupId/options`, `PUT/DELETE /addon-groups/:groupId/options/:optionId`
- **Settings & Preview**: `GET/PUT /settings`, `PATCH /settings/restaurant-status`, `PATCH /settings/pause-orders`, `PATCH /settings/busy-mode`, `PATCH /settings/dine-in`, `GET /preview`

---

## 8. Phase 5 Order Creation & Tracking Contracts

### Create Order Request (`POST /api/v1/public/restaurants/:slug/orders`)

```json
{
  "qrToken": "<RAW_TABLE_QR_TOKEN>",
  "idempotencyKey": "ord-f9d8420c-88ab-4520-9cd0-12a4a7b51110",
  "customerName": "Aarav",
  "customerPhone": "",
  "specialInstructions": "Please serve all dishes together",
  "items": [
    {
      "menuItemId": "66f100000000000000000101",
      "quantity": 2,
      "selectedAddons": [
        { "addonGroupId": "66f100000000000000000201", "optionIds": ["66f100000000000000000301"] }
      ],
      "specialInstructions": "Less spicy"
    }
  ]
}
```

### Idempotency & Security Rules
- **No Frontend Price Trust**: Base prices, add-on prices, taxes, and service charges are queried from MongoDB and computed in integer minor units.
- **Unique Idempotency**: Enforced atomically via `{ restaurantId: 1, idempotencyKey: 1 }` unique index + SHA-256 `requestFingerprint`. Identical retries replay the existing confirmation cleanly (`200 OK`); mismatched payloads reject with `409 IDEMPOTENCY_KEY_CONFLICT`.
- **Immutable Order Snapshots**: `Order.items` preserves `itemName`, `basePrice`, `selectedAddons[]`, `unitPrice`, and `lineTotal` at purchase time so later menu price updates never affect historical orders.
- **Socket.IO Rooms**: Customers subscribe to `public:order:<slug>:<orderAccessToken>` (validated server-side via SHA-256 hash before joining) to receive `customer:order-status-updated`.

---

## 9. Operational Modules (Milestones 6–10)

### Orders & Kitchen Display System
- `GET /api/v1/orders`, `GET /api/v1/orders/:id`, `PATCH /api/v1/orders/:id/status`
- `GET /api/v1/kitchen/orders`, `POST /api/v1/kitchen/orders/:id/accept|start|ready`, `PATCH /api/v1/kitchen/orders/:id/delay|priority|notes`

### Floor Staff, Service Requests, Wi-Fi & Safe Table Closure
- `POST /api/v1/public/restaurants/:slug/service-requests`, `GET /api/v1/public/restaurants/:slug/qr/:qrToken/service-requests`
- `GET /api/v1/service-requests`, `PATCH /api/v1/service-requests/:id/accept|in-progress|complete`
- `GET /api/v1/staff/serving-queue`, `GET/POST /api/v1/staff/tasks`, `PATCH /api/v1/staff/tasks/:id/status`, `PATCH /api/v1/staff/:id/assignments`
- `GET/PUT /api/v1/wifi`, `GET /api/v1/public/restaurants/:slug/qr/:qrToken/wifi`
- `POST /api/v1/tables/:id/sessions/:sessionId/close` (blocks unresolved kitchen orders or unpaid bills unless `forceOverride: true`), `POST /api/v1/tables/:id/mark-cleaned`

### Billing, Payments & Webhooks
- `GET /api/v1/billing/bills`, `GET /api/v1/billing/bills/:id`, `POST /api/v1/billing/bills/generate`, `POST /api/v1/billing/bills/:id/settle`
- `GET /api/v1/public/restaurants/:slug/qr/:qrToken/bill`, `POST /api/v1/public/restaurants/:slug/qr/:qrToken/payments/create`
- `GET /api/v1/payments`, `POST /api/v1/payments/create`, `POST /api/v1/payments/verify`, `POST /api/v1/payments/:id/refund`
- `POST /api/v1/public/payments/webhook` (HMAC signature verified & event-ID deduplicated)

### Analytics, Reviews, Notifications & Super Admin SaaS Control
- `GET /api/v1/analytics/overview|revenue|orders|top-items|export` (`range=today|yesterday|7d|30d|custom`)
- `POST /api/v1/public/restaurants/:slug/reviews`, `GET /api/v1/reviews`, `PATCH /api/v1/reviews/:id/respond`
- `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`, `POST /api/v1/notifications/read-all`
- `GET /api/v1/restaurants/entitlements`
- `GET/POST /api/v1/admin/plans`, `PATCH /api/v1/admin/plans/:id`, `GET /api/v1/admin/subscriptions`, `POST /api/v1/admin/subscriptions/assign`, `GET /api/v1/admin/audit-logs`, `GET/PUT /api/v1/admin/settings`
- `POST /api/v1/admin/restaurants`, `PATCH /api/v1/admin/restaurants/:id/onboarding`, `GET /api/v1/admin/analytics`, `GET /api/v1/admin/invoices`, `GET /api/v1/admin/payments`, `GET /api/v1/admin/roles-matrix`, `GET /api/v1/admin/integrations`, `POST /api/v1/admin/integrations/test-email`, `GET /api/v1/admin/notifications-center`, `GET /api/v1/admin/system-health`
- `PATCH /api/v1/staff/:id/permissions` (Owner-configurable custom permissions per staff/manager membership)
