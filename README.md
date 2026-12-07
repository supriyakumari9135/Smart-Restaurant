# Restroonly

**Restroonly** — *One Platform. Complete Restaurant Management.*

Restroonly is an all-in-one multi-tenant restaurant management and digital ordering platform built as an independent Next.js App Router frontend and Express.js + TypeScript + MongoDB Atlas modular monolithic backend.

- **Phase 1**: Monorepo foundation, pure-white colorful UI design system, reusable components, Express + Mongoose + Socket.IO baseline, and UI preview screens.
- **Phase 2**: Authentication, rotating HttpOnly refresh cookies, CSRF protection, role-based access control (RBAC), multi-tenant `RestaurantMembership` data isolation, owner registration & email verification, 4-step restaurant onboarding wizard, staff invitation lifecycle, Super Admin governance, and audit logging.
- **Phase 3**: Restaurant Profile & Operating Hours, Restaurant Settings (General, Dining, QR, Notifications), Dining Sections / Floors CRUD, Table Management (single & bulk creation, 8-status tracking, dining sessions open/close, reservations, activity timeline), Cryptographic QR Code Generation/Rotation/Download (PNG & SVG) with 3 print templates, and Rate-Limited Public QR Resolution (`/qr/[token]`).
- **Phase 4**: Digital Menu Management & Availability System (`MenuCategory`, `MenuItem`, `AddonGroup`, `AddonOption`, `MenuSettings`, `MenuImage`), secure multipart image upload + Cloudinary/local fallback, item availability/sold-out/bestseller/publish flows, authoritative restaurant availability (OPEN/CLOSED, Pause Orders, Busy Mode, Dine-In), live customer menu preview (`/owner/menu/preview`), read-only Public Menu APIs, and Socket.IO tenant-isolated realtime updates.
- **Phase 5**: Customer QR Ordering, Scoped Cart, Checkout & Order Tracking (`/r/[restaurantSlug]/table/[qrToken]`, `/checkout`, `/r/[restaurantSlug]/order/[orderAccessToken]`), atomic `OrderCounter` order numbering (`ORD-YYYY-0001`), server-side minor-unit pricing + tax/service charge computation, immutable `Order` / `OrderItem` snapshots, idempotent checkout protection, cryptographic `orderAccessToken` tracking, and Socket.IO realtime order status updates.
- **Milestones 6–10 (Full Operational SaaS Platform)**:
  - **Order & Kitchen Display System (KDS)**: Authoritative state machine (`RECEIVED -> PREPARING -> READY -> SERVED | CANCELLED`), 3-column `/kitchen/dashboard` with live elapsed timers, accept/start/ready/delay/priority/notes actions, and `/owner/orders`.
  - **Floor Staff, Service Requests, Wi-Fi & Safe Table Closure**: Customer QR quick requests (`CALL_WAITER`, `WATER`, `CUTLERY`, `BILL`, etc.) with duplicate cooldown, waiter `/staff/dashboard` serving queue + tasks + table assignments, encrypted guest Wi-Fi (`/owner/wifi`), and session closure checks preventing closure with unpaid bills or active orders unless audited force-override.
  - **Billing & Payment Abstraction**: Snapshot-based `Bill` generation (`BILL-YYYY-0001`), cash counter settlement & printable receipts (`/owner/billing`), Razorpay/Cashfree HMAC signature verification & idempotent webhooks (`/owner/payments`, honest `503` unconfigured behavior without credentials), and partial/full refunds.
  - **Analytics, Reviews & Notifications**: Real MongoDB aggregations separating collected paid revenue from unpaid order value, Recharts dashboards (`/owner/dashboard`, `/owner/analytics`), CSV report export, verified guest reviews (`/owner/reviews`), and live notification inbox (`/owner/notifications`).
  - **SaaS Plans, Entitlements & Super Admin**: `SubscriptionPlan`, `Subscription`, `PlatformSettings`, quota enforcement (`assertResourceQuota`) with preserved historical reads on expired plans, `/super-admin/plans`, and `/super-admin/audit-logs`.

---

## Technology Stack

- **Frontend (`frontend/`)**: Next.js 16 (App Router), React 19, TypeScript (`strict: true`), Tailwind CSS v4, shadcn/ui, Lucide React, TanStack React Query, Zustand, React Hook Form + Zod, Axios
- **Backend (`backend/`)**: Node.js, Express.js 5, TypeScript (`strict: true`), MongoDB Atlas + Mongoose, Socket.IO, Zod, `jsonwebtoken`, `bcrypt`, `cookie-parser`, `nodemailer`, `helmet`, `express-rate-limit`
- **Testing & Tooling**: Vitest + Supertest + `mongodb-memory-server` (Replica Set integration tests), ESLint, Prettier, Concurrently

---

## Environment Setup

Copy example files before starting:

```bash
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env.local
```

### Backend Environment Variables (`backend/.env.example`)
- `NODE_ENV=development`
- `PORT=5000`
- `MONGODB_URI=` (MongoDB Atlas connection URI; required in production)
- `CLIENT_URL=http://localhost:3000`
- `JWT_ACCESS_SECRET=`, `JWT_REFRESH_SECRET=`, `COOKIE_SECRET=` (required min 32 chars in production)
- `JWT_ACCESS_EXPIRES_IN=15m`, `JWT_REFRESH_EXPIRES_IN=7d`
- `EMAIL_PROVIDER=preview` (`preview` in dev/test, `smtp` in production with SMTP URL in `EMAIL_API_KEY`)
- `EMAIL_FROM=no-reply@restroonly.local`
- `EMAIL_VERIFICATION_URL=http://localhost:3000/verify-email`
- `PASSWORD_RESET_URL=http://localhost:3000/reset-password`
- `INVITATION_ACCEPT_URL=http://localhost:3000/accept-invitation`
- `PUBLIC_QR_BASE_URL=http://localhost:3000` (Base URL encoded into generated table QR codes)
- `CLOUDINARY_CLOUD_NAME=`, `CLOUDINARY_API_KEY=`, `CLOUDINARY_API_SECRET=` (Optional; falls back to SVG placeholder storage in local dev)
- `PAYMENT_PROVIDER=none`, `RAZORPAY_KEY_ID=`, `RAZORPAY_KEY_SECRET=`, `RAZORPAY_WEBHOOK_SECRET=`, `CASHFREE_APP_ID=`, `CASHFREE_SECRET_KEY=`, `CASHFREE_WEBHOOK_SECRET=`, `CASHFREE_ENV=sandbox` (Optional online payment gateways; cash billing works without credentials)

### Frontend Environment Variables (`frontend/.env.example`)
- `NEXT_PUBLIC_API_URL=http://localhost:5000/api/v1`

---

## Development & Verification Commands

```bash
# Install dependencies (root, backend, frontend)
npm run install:all

# Start backend (:5000) and frontend (:3000) concurrently
npm run dev

# Provision an initial Super Admin (requires MONGODB_URI)
cd backend
$env:SUPER_ADMIN_NAME="Platform Admin"
$env:SUPER_ADMIN_EMAIL="admin@smartrestaurant.local"
$env:SUPER_ADMIN_PASSWORD="StrongAdminPassword123!"
npm run seed:super-admin

# Full verification pipeline
npm run typecheck
npm run lint
npm run test
npm run build
```

---

## Key Frontend Routes

- **Public Auth & Guest QR**: `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/accept-invitation`, `/select-restaurant`, `/unauthorized`, `/qr/[token]`, `/r/[restaurantSlug]/table/[qrToken]`, `/r/[restaurantSlug]/table/[qrToken]/checkout`, `/r/[restaurantSlug]/order/[orderAccessToken]`
- **Owner Onboarding Wizard**: `/onboarding/restaurant`, `/onboarding/location`, `/onboarding/business`, `/onboarding/review`
- **Owner / Manager Area**: `/owner/dashboard`, `/owner/orders`, `/owner/service-requests`, `/owner/billing`, `/owner/payments`, `/owner/analytics`, `/owner/reviews`, `/owner/wifi`, `/owner/notifications`, `/owner/team`, `/owner/team/invitations`, `/owner/restaurant-profile`, `/owner/tables`, `/owner/tables/create`, `/owner/tables/[id]`, `/owner/dining-sections`, `/owner/qr-management`, `/owner/menu`, `/owner/menu/categories`, `/owner/menu/items`, `/owner/menu/addons`, `/owner/menu/settings`, `/owner/menu/preview`, `/owner/profile`, `/owner/settings`
- **Staff & Kitchen Areas**: `/staff/dashboard`, `/staff/profile`, `/kitchen/dashboard`
- **Super Admin Area**: `/super-admin/dashboard`, `/super-admin/restaurants`, `/super-admin/onboarding`, `/super-admin/analytics`, `/super-admin/plans`, `/super-admin/subscriptions`, `/super-admin/invoices`, `/super-admin/users`, `/super-admin/roles`, `/super-admin/audit-logs`, `/super-admin/settings`, `/super-admin/integrations`, `/super-admin/notifications`, `/super-admin/system-health`
- **Role Login Portals**: `/login`, `/login/owner`, `/login/kitchen`, `/login/staff`, `/login/super-admin`
- **Phase 1 UI Previews**: `/`, `/dashboard`, `/kitchen`, `/menu`, `/tables`

---

## Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [Authentication Lifecycle](docs/AUTHENTICATION.md)
- [Authorization & RBAC](docs/AUTHORIZATION.md)
- [Multi-Tenant Isolation](docs/MULTI_TENANT.md)
- [Security Architecture](docs/SECURITY.md)
- [Database Architecture](docs/DATABASE.md)
- [API Reference](docs/API.md)
- [Menu Management](docs/MENU_MANAGEMENT.md)
- [Food Item & Image Management](docs/FOOD_ITEM_MANAGEMENT.md)
- [Add-on Customization System](docs/ADDON_SYSTEM.md)
- [Menu Availability & Controls](docs/MENU_AVAILABILITY.md)
- [Public Menu API & Realtime](docs/PUBLIC_MENU_API.md)
- [Development Guide](docs/DEVELOPMENT.md)
