# Backup, Recovery & Incident Response Plan

## 1. MongoDB Atlas Backup & Recovery

- **Continuous / Scheduled Snapshots**: Enable MongoDB Atlas Cloud Backups with automated daily snapshots (30-day retention) + Point-in-Time Restore (PITR) where supported, encrypted at rest with Atlas KMS.
- **Access Control**: Restrict backup restore permissions to designated Infrastructure/Super Admin principals with MFA.
- **Verification**: Periodically restore latest snapshot into an isolated staging cluster and run smoke checks against orders, bills, tables, and authentication collections before approving production restore.

## 2. Compromised Credential & Session Containment

- **Compromised User / Staff Account**:
  1. Suspend/disable user via Super Admin (`/super-admin/users` or `PATCH /api/v1/admin/users/:id/status`) — automatically revokes all active `RefreshSession` rows for that user.
  2. Reset credentials via secure password reset token.
- **Compromised Table QR Code**:
  - Rotate the table QR via Owner QR Management (`POST /api/v1/tables/:id/qr/regenerate`), immediately invalidating the previous hashed token.
- **Leaked Signing or Gateway Secret**:
  1. Rotate `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`, Razorpay/Cashfree webhook secrets, or Cloudinary API secret in secret manager immediately.
  2. Revoke active `RefreshSession` documents and restart backend processes to purge in-memory sessions/caches.

## 3. Payment & Audit Investigation

- Inspect immutable `AuditLog`, `Payment`, and `SubscriptionPayment` records scoped by `restaurantId`, `X-Request-Id`, and timestamps.
- Cross-check gateway dashboard (Razorpay/Cashfree) payment IDs against stored `processedWebhookEventIds` before issuing refunds or manual adjustments.
