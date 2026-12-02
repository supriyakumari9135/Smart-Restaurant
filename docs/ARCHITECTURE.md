# Smart Restaurant OS — System Architecture

## 1. Overview

**Smart Restaurant OS** is a multi-tenant Digital Restaurant Operating Platform designed as a modular monorepo with an independent Next.js frontend and an Express.js + TypeScript modular monolithic backend.

The platform serves multiple personas across each restaurant tenant:
- **Customers**: Mobile-first QR menu, ordering, and live order tracking.
- **Restaurant Owners / Managers**: Analytics, menu, table & QR management, billing, and staff operations.
- **Kitchen Staff (KDS)**: Real-time kitchen queue display across `New -> Preparing -> Ready`.
- **Waiters / Service Staff**: Mobile-friendly table status and guest service request workflow.
- **Super Admins**: Platform-wide SaaS tenant management, subscriptions, and telemetry.

---

## 2. Frontend & Backend Separation

The repository keeps `frontend/` and `backend/` strictly decoupled:

- **Frontend (`frontend/`)**:
  - Next.js App Router with TypeScript strict mode.
  - Route groups isolate panel layouts: `(public)`, `(customer)`, `(owner)`, `(kitchen)`, `(staff)`, and `(super-admin)`.
  - Centralized Axios API client (`src/lib/api-client.ts`) and TanStack React Query (`src/lib/query-client.ts`) consume backend REST APIs via `NEXT_PUBLIC_API_URL`.
  - Zustand manages lightweight client-only UI and cart state.
  - Zero backend secrets ever touch `NEXT_PUBLIC_*` variables.

- **Backend (`backend/`)**:
  - Node.js + Express.js + TypeScript modular monolith mounted on a single HTTP server.
  - Strictly layered internal architecture (`routes -> validation -> controller -> service -> model`).
  - Independent deployment unit communicating exclusively over REST (`/api/v1/*`) and Socket.IO WebSockets.

---

## 3. Modular Monolith Design (Backend)

Instead of premature microservices, Phase 1 establishes a **modular monolith** under `backend/src/modules/`:

```
modules/
  health/          # Phase 1: Health check (GET /api/v1/health)
  auth/            # Phase 2: JWT login, refresh token rotation, email verification, password reset
  users/           # Phase 2: User accounts, restaurant team & invitations
  admin/           # Phase 2: Super Admin platform governance
  restaurants/     # Phase 3: Tenant profile, operating hours, branding media, settings
  dining-sections/ # Phase 3: Dining zones / floors management & table counts
  tables/          # Phase 3: Dining tables, bulk creation, sessions, reservations, QR issuance
  public/          # Phase 3-4: Rate-limited public QR resolution & public read-only menu APIs
  menu/            # Phase 4: Categories, food items, images, addon groups/options, availability & preview
  orders/          # Future: Cart-to-order lifecycle & status state machine
  kitchen/         # Future: KDS station queues & preparation timers
  staff/           # Future: Waiter assignments & service requests
  billing/         # Future: Check splitting, tax/discounts, invoices
  payments/        # Future: Gateway webhooks & payment reconciliation
  analytics/       # Future: Revenue, dish velocity, peak hour metrics
  reviews/         # Future: Post-dining ratings & feedback
  notifications/   # Future: In-app, push, and socket notifications
```

Each module will strictly encapsulate:
1. `<module>.model.ts` — Mongoose schema & indexes (with mandatory `restaurantId` tenant scoping).
2. `<module>.validation.ts` — Zod input validation schemas.
3. `<module>.service.ts` — Business rules, tenant-scoped queries, transactions.
4. `<module>.controller.ts` — HTTP request/response marshaling via `asyncHandler`.
5. `<module>.routes.ts` — Express router mounted in `src/modules/index.ts`.

---

## 4. Multi-Tenant Architecture

Smart Restaurant OS operates as a **shared-database, shared-schema multi-tenant SaaS**:

1. **Tenant Key (`restaurantId`)**: Every restaurant-owned collection includes a required, indexed `restaurantId` field referencing `restaurants._id`.
2. **Server-Derived Context**: In Phase 2+, `restaurantId` is extracted from verified JWT claims (for authenticated staff/owners) or signed table QR session tokens (for dining customers). **Frontend-supplied `restaurantId` headers or body fields are never trusted as authorization.**
3. **Query Enforcement**: Service-layer repository helpers enforce `{ restaurantId: ctx.restaurantId }` predicates on every read, update, and delete query.
4. **Role-Based Access Control (RBAC)**: Roles (`SUPER_ADMIN`, `OWNER`, `MANAGER`, `WAITER`, `KITCHEN_STAFF`, `CASHIER`, `CUSTOMER`) restrict endpoint access and Socket.IO room subscriptions.

---

## 5. Real-Time Architecture (Socket.IO)

Socket.IO attaches directly to the Express HTTP server (`backend/src/server.ts`) via `backend/src/config/socket.ts`.

- **CORS Alignment**: Uses the same validated origin allowlist (`CLIENT_URL`) as Express.
- **Room Naming Convention**:
  - `restaurant:<restaurantId>` — General restaurant broadcast
  - `restaurant:<restaurantId>:kitchen` — Kitchen Display System (KDS)
  - `restaurant:<restaurantId>:waiters` — Waiter/service alerts
  - `restaurant:<restaurantId>:table:<tableId>` — Customer table session updates
- **Event Naming Convention**: `<domain>:<action>`
  - `order:new`, `order:accepted`, `order:preparing`, `order:ready`
  - `waiter:request`, `table:status`, `payment:confirmed`
- **Security Gate**: Socket middleware will verify JWT/table-session tokens before joining any private `restaurant:*` room in Phase 2+.

---

## 6. Security Foundation

- `helmet` HTTP security headers.
- Strict CORS origin checks via `CLIENT_URL`.
- Express JSON/URL-encoded payload size limits (`1mb`).
- Global API rate limiting (`express-rate-limit`).
- Zod schema validation middleware (`src/middleware/validate.ts`).
- Safe redacting logger (`src/utils/logger.ts`) preventing secret/token leaks.
- Centralized error handler (`src/middleware/errorHandler.ts`) hiding internal stack traces in production.
