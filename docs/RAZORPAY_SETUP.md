# Smart Restaurant OS — Razorpay Subscription Payment Integration Guide

> **Scope**: End-to-end Razorpay subscription payment architecture covering backend SDK integration, HMAC signature verification, raw-body webhooks, idempotency, payment reconciliation, MongoDB schemas, and production deployment.

---

## 1. Pricing & Business Rules

- **Monthly Plan (`MONTHLY`)**: ₹299 (`29900` paise), INR currency, 1 calendar month duration.
- **Six-Month Plan (`SIX_MONTHS`)**: ₹1,194 upfront (`119400` paise), INR currency, 6 calendar months duration (effective ₹199/month; saves ₹600 vs six monthly payments).
- **Free Trial (`TRIAL`)**: Configurable duration and enabled/disabled toggle via Super Admin; assigned once per restaurant/owner; no payment required during active trial.
- **Authority**: Plan prices and durations are stored authoritatively in MongoDB `SubscriptionPlan` documents (`subscriptionPlan.model.ts`) and calculated strictly on the backend. Frontend amounts are never trusted.

---

## 2. Environment Variables Configuration

Add these variables to `backend/.env` (never commit real secrets to Git):

```env
PAYMENT_PROVIDER=razorpay
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxxxxxx
RAZORPAY_WEBHOOK_SECRET=xxxxxxxxxxxxxxxxxxxxxxxx

# Keep Cashfree inactive
CASHFREE_APP_ID=
CASHFREE_SECRET_KEY=
CASHFREE_WEBHOOK_SECRET=
CASHFREE_ENV=sandbox
```

### Security Rules
- Only `RAZORPAY_KEY_ID` (public Key ID) is returned to the frontend during checkout order creation.
- **Never** expose `RAZORPAY_KEY_SECRET` or `RAZORPAY_WEBHOOK_SECRET` with `NEXT_PUBLIC_`, `VITE_`, or `EXPO_PUBLIC_` prefixes.
- **Never** commit real credentials to `.env.example` or documentation.

---

## 3. Razorpay Account Setup & Keys

### Test Mode (Local & Staging)
1. Sign in to the [Razorpay Dashboard](https://dashboard.razorpay.com/).
2. Switch the top toggle to **Test Mode**.
3. Go to **Account & Settings → Website and App Settings → API Keys**.
4. Click **Generate Test Key** to obtain `RAZORPAY_KEY_ID` (`rzp_test_...`) and `RAZORPAY_KEY_SECRET`.
5. Copy both values into `backend/.env`.

### Live Mode (Production)
1. Complete Razorpay KYC / business activation in Live Mode.
2. Switch the top toggle to **Live Mode**.
3. Generate Live API Keys (`rzp_live_...`) under **Account & Settings → API Keys**.
4. Store them securely in the production server environment (`backend/.env` or hosting secret store).

---

## 4. Webhook Creation & Raw Body Preservation

1. In Razorpay Dashboard (**Test Mode** for staging, **Live Mode** for production), go to **Account & Settings → Webhooks → + Add New Webhook**.
2. Set the Webhook URL:
   - Production: `https://YOUR_API_DOMAIN/api/v1/payments/webhook`
   - *(Legacy compatible alias also supported: `https://YOUR_API_DOMAIN/api/v1/billing/subscription/webhooks/RAZORPAY`)*
3. Create a strong **Webhook Secret** and store the exact same value as `RAZORPAY_WEBHOOK_SECRET` in backend environment variables.
4. Subscribe to events:
   - `payment.captured`
   - `order.paid`
   - `payment.failed`
5. Express captures `req.rawBody` inside `backend/src/app.ts` (`express.json({ verify })`), and `verifyRazorpayWebhookSignature` verifies `X-Razorpay-Signature` against the unmodified raw body.

---

## 5. Architecture & Payment Flow

### Backend Modules
- `backend/src/config/razorpay.config.ts`: Validates runtime credentials & constructs the official `razorpay` Node.js SDK client.
- `backend/src/utils/razorpaySignature.ts`: Constant-time checkout and raw-body webhook HMAC verification.
- `backend/src/services/razorpay.service.ts`: Centralized Razorpay SDK wrapper (`createOrder`, `fetchOrder`, `fetchOrderPayments`, `fetchPayment`, `capturePayment`).
- `backend/src/services/paymentProvider.service.ts`: Active provider enforcement (`RAZORPAY` active; `CASHFREE` inactive) delegating Razorpay operations to `razorpayService`.
- `backend/src/services/subscription.service.ts`: Checkout order creation, server signature + Razorpay API verification, webhook handler (`payment.captured`, `order.paid`, `payment.failed`), reconciliation (`reconcilePendingSubscriptionPayments`), calendar-month expiry computation, and Super Admin payment analytics.
- `backend/src/jobs/subscriptionScheduler.ts`: Runs expiry transitions, reminder notifications, and pending Razorpay reconciliation sweeps every 6 hours.

### API Endpoints
| Endpoint | Auth / Access | Purpose |
| :--- | :--- | :--- |
| `POST /api/v1/subscriptions/checkout` | Owner / Billing Manage + `paymentRateLimiter` | Creates Razorpay order in integer paise, saves `PENDING` `SubscriptionPayment`, returns `orderId` + public `keyId` |
| `POST /api/v1/payments/verify` | Owner / Billing Manage + `paymentRateLimiter` | Verifies checkout signature, validates payment/amount/currency via Razorpay API, activates/extends subscription atomically |
| `POST /api/v1/payments/webhook` | Public (Razorpay `X-Razorpay-Signature` required) | Idempotently processes `payment.captured`, `order.paid`, and `payment.failed` events using `WebhookEvent` unique index |
| `POST /api/v1/subscriptions/reconcile` | Owner / Billing Manage + `paymentRateLimiter` | Checks unresolved `PENDING` Razorpay orders for that tenant against Razorpay API |
| `GET /api/v1/admin/subscription-payments` | Super Admin (`admin:restaurants:read`) | Lists filtered payments (`status`, `planCode`, `fromDate`, `toDate`, `search`) with revenue analytics |
| `POST /api/v1/admin/subscription-payments/reconcile` | Super Admin (`admin:restaurants:manage`) | Runs reconciliation across pending Razorpay subscription payments |

*(Backward-compatible routes `/api/v1/billing/subscription/checkout`, `/api/v1/billing/subscription/verify`, `/api/v1/billing/subscription/reconcile`, and `/api/v1/billing/subscription/webhooks/RAZORPAY` remain active.)*

---

## 6. MongoDB Payment & Subscription Records

- **`subscriptionPayments`** (`subscriptionPayment.model.ts`):
  - `restaurantId`, `subscriptionId`, `internalPaymentReference` (unique sparse), `planCode`, `planName`, `billingDurationMonths`, `amount`, `amountPaise`, `currency`, `provider`, `providerOrderId` (unique sparse), `providerPaymentId` (unique sparse), `status` (`PENDING` | `PAID` | `FAILED` | `REFUNDED`), `verificationStatus` (`UNVERIFIED` | `VERIFIED` | `FAILED` | `RECONCILED`), `processedWebhookEventIds`, `failureReason`, `paidAt`, `lastReconciledAt`, `reconciliationAttempts`.
- **`webhookEvents`** (`webhookEvent.model.ts`):
  - Unique compound index `{ provider: 1, eventId: 1 }` preventing duplicate webhook settlement or double subscription extension.
- **`subscriptions`** (`subscription.model.ts`):
  - Tracks `status`, `startDate`, `expiryDate`, `lastPaymentId`, `lastPaymentAmount`, `lastPaymentDate`, and `renewalHistory[]`.

---

## 7. Local Development & Test Checklist

1. Start backend (`cd backend && npm run dev`) and frontend (`cd frontend && npm run dev`).
2. Run automated test suite (`cd backend && npx vitest run tests/subscription.test.ts`):
   - Monthly ₹299 (`29900` paise) and 6-Month ₹1,194 (`119400` paise) checkout creation
   - Invalid signature rejected & marked `FAILED` without activating subscription
   - Checkout cancellation handling & pending retry safety
   - `payment.captured` & `order.paid` webhook activation with raw body signature check
   - Duplicate webhook & duplicate frontend verification idempotency (single activation, single notification)
   - Webhook arriving before frontend callback & callback arriving before webhook
   - Early renewal preserving remaining days + expired renewal restoring QR ordering/KDS access
   - Cross-tenant verification rejection (`403`)
   - Pending payment reconciliation via mocked Razorpay order payments lookup
   - Unconfigured gateway failing safely with `503 PAYMENT_PROVIDER_UNCONFIGURED`

---

## 8. Production Deployment (Contabo VPS / PM2 / Nginx / Vercel)

### Backend VPS (PM2 + Nginx)
1. Ensure Nginx proxies `/api/` cleanly to `http://127.0.0.1:5000` over HTTPS without altering request bodies (`proxy_set_header Host $host;`, `proxy_set_header X-Forwarded-Proto $scheme;`).
2. Update production `backend/.env` with Live Mode `PAYMENT_PROVIDER=razorpay`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and `CLIENT_URL=https://YOUR_FRONTEND_DOMAIN`.
3. Rebuild and restart PM2 cleanly:
   ```bash
   cd backend
   npm ci
   npm run build
   pm2 reload ecosystem.config.js --update-env
   ```
   *(Or `pm2 restart smart-restaurant-backend --update-env` matching your PM2 process name.)*
4. Confirm logs cleanly show server startup with zero secret values logged: `pm2 logs smart-restaurant-backend --lines 50`.

### Frontend (Vercel or VPS)
- Deploy `frontend/` with `NEXT_PUBLIC_API_URL=https://YOUR_API_DOMAIN/api/v1`.
- Never place any Razorpay secret or webhook secret into Vercel or `NEXT_PUBLIC_*` variables.

### Production Go-Live Checklist
- [ ] Live `RAZORPAY_KEY_ID` (`rzp_live_...`), `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` set on backend server.
- [ ] `PAYMENT_PROVIDER=razorpay` confirmed in production backend environment.
- [ ] Live Mode webhook created pointing to `https://YOUR_API_DOMAIN/api/v1/payments/webhook` for `payment.captured`, `order.paid`, `payment.failed`.
- [ ] HTTPS certificate active and Nginx forwarding confirmed (`curl -I https://YOUR_API_DOMAIN/api/v1/health`).
- [ ] MongoDB Atlas production connectivity verified (`GET /api/v1/health` / Super Admin System Health).
- [ ] Execute one small verified live payment test and confirm receipt in MongoDB, Owner Dashboard, Notifications, and Super Admin Payments Ledger.

---

## 9. Troubleshooting Guide

- **`503 PAYMENT_PROVIDER_UNCONFIGURED`**: Verify `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are non-empty in `backend/.env` and restart PM2 with `--update-env`.
- **`401 INVALID_WEBHOOK_SIGNATURE`**: Confirm `RAZORPAY_WEBHOOK_SECRET` matches the Webhook Secret saved in Razorpay Dashboard for the matching mode (Test vs Live), and confirm requests arrive at Express with unmodified JSON body (`X-Razorpay-Signature` intact).
- **Payment captured in Razorpay but UI closed early**: Click **Check Pending Payment Status** on `/owner/subscription` (calls `POST /api/v1/subscriptions/reconcile`), or wait for the background scheduler reconciliation sweep.
