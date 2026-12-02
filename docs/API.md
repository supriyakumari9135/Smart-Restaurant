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
| `/api/v1/auth` | `auth` | Login, token refresh, logout, password reset |
| `/api/v1/users` | `users` | Profile and account operations |
| `/api/v1/restaurants` | `restaurants` | Tenant registration and settings |
| `/api/v1/tables` | `tables` | Tables, zones, and QR token issuance |
| `/api/v1/menu` | `menu` | Categories, dishes, addons |
| `/api/v1/orders` | `orders` | Order creation and status updates |
| `/api/v1/kitchen` | `kitchen` | KDS ticket workflows |
| `/api/v1/staff` | `staff` | Waiter tasks and service requests |
| `/api/v1/billing` | `billing` | Bills, splits, tax breakdown |
| `/api/v1/payments` | `payments` | Payment intents and webhooks |
| `/api/v1/analytics` | `analytics` | Sales & operational metrics |
| `/api/v1/reviews` | `reviews` | Customer ratings and feedback |
| `/api/v1/notifications` | `notifications` | Notification feed and read state |
