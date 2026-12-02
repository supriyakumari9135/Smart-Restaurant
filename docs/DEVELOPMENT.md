# Smart Restaurant OS — Development Guide

## 1. Coding Standards

### General
- **TypeScript Strict Mode** is enforced across both `frontend/` and `backend/`. Never introduce `any` without an explicit architectural justification.
- **Formatting**: Prettier (`semi: true`, `singleQuote: true`, `printWidth: 100`).
- **Linting**: ESLint configured independently for Next.js (`frontend/`) and Node/TypeScript (`backend/`).
- **Security**: Never hardcode credentials, API keys, JWT secrets, or connection strings. Never log `password`, `token`, `authorization`, or `.env` values.

### Frontend Conventions
- **App Router Route Groups**: Keep panel layouts separated cleanly under `(public)`, `(customer)`, `(owner)`, `(kitchen)`, `(staff)`, `(super-admin)`.
- **Component Boundaries**:
  - `src/components/ui/` — Primitive UI elements (Button, Card, Badge, Input, Dialog, Dropdown).
  - `src/components/common/` — Reusable cross-domain components (SearchBar, DataTable, PageHeader, StatusBadge, EmptyState, LoadingState, ErrorState).
  - `src/components/layouts/` — Responsive panel shells.
  - `src/features/<domain>/` — Domain-specific UI components, feature hooks, and feature types (`menu/`, `tables/`, `auth/`).
- **API & Realtime Calls**: Always go through `src/lib/api-client.ts`, `src/services/*.service.ts`, and Socket.IO sync hooks (`src/hooks/use-menu-socket.ts`) wrapped in TanStack React Query. Never hardcode API URLs inside UI components.
- **Image Uploads**: Use `FoodImageUploader` + `FoodImageGallery` backed by multipart `POST /api/v1/menu/images/upload` with magic-byte validation on the backend.
- **Design System**: Pure white `#FFFFFF` primary backgrounds, `#F8FAFC` secondary surfaces, `#111827` primary text, `#64748B` secondary text, `#E5E7EB` borders, and vibrant semantic card accents (`#2563EB`, `#8B5CF6`, `#EC4899`, `#F97316`, `#FACC15`, `#10B981`, `#EF4444`).

### Backend Conventions
- **Modular Structure**: Every feature lives inside `src/modules/<module>/` with separated `model`, `validation`, `service`, `controller`, and `routes`.
- **Error Handling**: Throw `AppError` for operational failures and wrap async controllers with `asyncHandler`.
- **Validation**: Use `validateRequest(zodSchema)` middleware before controller logic runs.

---

## 2. Folder Conventions

- Use `kebab-case` for multi-word frontend component/utility files (`api-client.ts`, `status-badge.tsx`, `stat-card.tsx`).
- Use `camelCase` or `<domain>.<layer>.ts` for backend modules (`health.controller.ts`, `health.routes.ts`).
- Keep files focused and small; extract shared helpers rather than duplicating code.

---

## 3. Git Workflow

1. Create feature branches off `main`:
   - `feat/<scope>-<description>` (e.g., `feat/auth-jwt-login`)
   - `fix/<scope>-<description>`
   - `chore/<scope>-<description>`
2. Verify before committing:
   - `npm run lint`
   - `npm run typecheck`
   - `npm run build`
   - `npm run test`
3. Never commit `.env`, `.env.local`, or secret files. Only commit `.env.example` templates.

---

## 4. Development Commands

Run from the repository root:

- `npm run dev` — Starts both `backend` (port 5000) and `frontend` (port 3000) concurrently.
- `npm run build` — Builds backend (`dist/`) and frontend (`.next/`).
- `npm run lint` — Runs ESLint across backend and frontend.
- `npm run typecheck` — Runs `tsc --noEmit` across backend and frontend.
- `npm run test` — Runs backend tests (Vitest + Supertest) and reports frontend test status.
