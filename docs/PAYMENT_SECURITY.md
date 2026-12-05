# Payment & Subscription Security

## Server-Side Payment Architecture (`paymentProvider.service.ts`, `payments.service.ts`, `subscriptions.service.ts`)

1. **Order Pricing & Minor-Unit Integrity (`orderPricing.service.ts`)**:
   - All item base prices, variant prices, add-on charges, tax percentages, and service charges are fetched from authoritative MongoDB records on the backend (`toMinorUnits` / integer paise arithmetic).
   - Client-supplied totals or prices are completely ignored; negative/zero quantities are rejected by Zod (`order.validation.ts`).
   - Orders preserve immutable snapshots (`items[].selectedVariant`, `selectedAddons`, `unitPrice`, `lineTotal`) so subsequent menu edits never alter historical bills.
   - Idempotency key + SHA-256 `requestFingerprint` prevents duplicate checkouts and detects payload tampering (`409 IDEMPOTENCY_KEY_CONFLICT`).

2. **Gateway Verification (Razorpay / Cashfree)**:
   - Payment orders are created exclusively on the backend (`/payments/intents` or subscription checkout).
   - Unconfigured gateway credentials fail closed with `503 PAYMENT_PROVIDER_UNCONFIGURED` rather than simulating success.
   - Client payment verification & webhooks validate HMAC-SHA256 signatures via constant-time comparison (`timingSafeEqualHex` / `crypto.timingSafeEqual`) using server-side `rawBody` buffer capture (`app.ts`).
   - Webhook settlement checks `processedWebhookEventIds` inside MongoDB transactions to prevent duplicate ledger settlement or double subscription extension.
   - INR subscription pricing (`₹299` Monthly, `₹1,194` Six-Month, configurable free trial) is validated against authoritative `SubscriptionPlan` documents on the server.
