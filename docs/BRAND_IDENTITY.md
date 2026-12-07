# Restroonly — Official Brand & Domain Configuration Guide

## 1. Official Brand Identity
- **Official Product Name**: `Restroonly`
- **Spelling Rule**: Always `Restroonly` (never `RestroOnly`, `Restro Only`, or `Restroonly OS`).
- **Primary Tagline**: `One Platform. Complete Restaurant Management.`
- **Short Tagline**: `Everything Your Restaurant Needs.`

---

## 2. Centralized Brand Assets (`frontend/public/brand/`)
- `restroonly-logo.svg` — Full horizontal icon + dark wordmark for light surfaces.
- `restroonly-logo-dark.svg` — Full horizontal icon + white wordmark for dark sidebars/surfaces.
- `restroonly-icon.svg` — Standalone square emblem mark.
- `restroonly-favicon.svg` — Compact 32x32 browser favicon.
- `restroonly-wordmark.svg` — Wordmark-only SVG.
- Reusable React component: `frontend/src/components/common/brand-logo.tsx` (`theme="light" | "dark"`, `size="sm" | "md" | "lg"`, `compact`, `subtitle`).
- Web Manifest: `frontend/public/manifest.webmanifest` (`name: "Restroonly"`, `short_name: "Restroonly"`).

---

## 3. Preserved Internal Identifiers (Intentionally Unchanged)
To prevent breaking active sessions, client storage, historical media paths, or deployment scripts, the following internal identifiers remain unchanged:
- **JWT Issuer / Audience (`backend/src/utils/jwt.ts`)**: `smart-restaurant-os` / `smart-restaurant-os-api` (changing breaks active tokens).
- **Customer Cart Storage Key (`frontend/src/stores/customer-cart-store.ts`)**: `smart-restaurant-customer-cart-v1` (preserves open customer carts).
- **Cloudinary Folder Prefix (`backend/src/services/media.service.ts`)**: `smart-restaurant-os/<restaurantId>/...` (preserves historical media paths).
- **Package Names (`package.json`)**: Kept stable (`smart-restaurant-os`, `smart-restaurant-os-backend`, `smart-restaurant-os-frontend`) while updating display descriptions.
- **Socket Events, Collections & API Route Paths**: Preserved without breaking routes or MongoDB collections.

---

## 4. Environment-Driven Domain Checklist
When switching to or updating your official Restroonly domains, update these environment variables without hardcoding domains in source files:
- **Frontend (Vercel / Host)**:
  - `NEXT_PUBLIC_API_URL=https://YOUR_API_DOMAIN/api/v1`
- **Backend (`.env` / PM2)**:
  - `CLIENT_URL=https://YOUR_FRONTEND_DOMAIN`
  - `EMAIL_FROM=no-reply@YOUR_VERIFIED_DOMAIN`
  - `EMAIL_VERIFICATION_URL=https://YOUR_FRONTEND_DOMAIN/verify-email`
  - `PASSWORD_RESET_URL=https://YOUR_FRONTEND_DOMAIN/reset-password`
  - `INVITATION_ACCEPT_URL=https://YOUR_FRONTEND_DOMAIN/accept-invitation`
  - `PUBLIC_QR_BASE_URL=https://YOUR_FRONTEND_DOMAIN`
- **Razorpay Dashboard**:
  - Live/Test Webhook URL: `https://YOUR_API_DOMAIN/api/v1/payments/webhook`
