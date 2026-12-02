# Smart Restaurant OS

**Smart Restaurant OS** is a production-oriented, multi-tenant SaaS Digital Restaurant Operating Platform. It unifies customer QR dining menus, restaurant owner analytics, Kitchen Display System (KDS) queues, table & QR orchestration, waiter workflows, billing, and super-admin platform governance.

> **Current Stage**: **Phase 1 — Project Foundation & Architecture**  
> Focuses on modular architecture, reusable UI design system, preview screens, API client, Express + TypeScript backend, Mongoose Atlas connectivity, Socket.IO foundation, and developer tooling.

---

## Technology Stack

### Frontend (`frontend/`)
- **Framework**: Next.js (App Router) + React + TypeScript (`strict: true`)
- **Styling & UI**: Tailwind CSS + shadcn/ui primitives + Lucide React icons
- **State & Data**: TanStack React Query, Zustand, Axios (`apiClient`)
- **Forms & Validation**: React Hook Form + Zod

### Backend (`backend/`)
- **Runtime & Framework**: Node.js + Express.js + TypeScript (`strict: true`)
- **Database**: MongoDB Atlas + Mongoose ODM
- **Realtime**: Socket.IO (shared HTTP server)
- **Security & Validation**: Helmet, CORS allowlist, `express-rate-limit`, Zod, JWT & `bcrypt` utilities

### Tooling
- ESLint (flat config), Prettier, Vitest + Supertest (backend integration tests), Concurrently, Git

---

## Prerequisites

- **Node.js**: `>= 20.x` (verified with `v24.22.1`)
- **npm**: `>= 10.x` (verified with `11.19.1`)
- **MongoDB Atlas** URI (optional during Phase 1 local UI/health testing; required for live DB connection and production)

---

## Installation

1. Clone the repository and enter the project directory:
   ```bash
   git clone https://github.com/supriyakumari9135/Smart-Restaurant.git
   cd "smart restaurant"
   ```

2. Install dependencies for root, backend, and frontend:
   ```bash
   npm run install:all
   ```

---

## Environment Setup

Copy the example environment templates before running locally or deploying:

### Backend (`backend/.env`)
```bash
cp backend/.env.example backend/.env
```
Variables in `backend/.env.example`:
- `PORT=5000`
- `NODE_ENV=development`
- `MONGODB_URI=` (MongoDB Atlas connection string)
- `JWT_ACCESS_SECRET=` (required in production, min 32 chars)
- `JWT_REFRESH_SECRET=` (required in production, min 32 chars)
- `CLIENT_URL=` (comma-separated allowed origins, defaults to `http://localhost:3000` in development)
- `CLOUDINARY_CLOUD_NAME=`
- `CLOUDINARY_API_KEY=`
- `CLOUDINARY_API_SECRET=`

### Frontend (`frontend/.env.local`)
```bash
cp frontend/.env.example frontend/.env.local
```
Variables in `frontend/.env.example`:
- `NEXT_PUBLIC_API_URL=http://localhost:5000/api/v1`

> Never expose backend secrets in `NEXT_PUBLIC_*` variables or commit `.env` files to Git.

---

## Development Commands

Run from the repository root:

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts backend (`http://localhost:5000`) and frontend (`http://localhost:3000`) concurrently |
| `npm run dev:backend` | Starts only the Express TypeScript backend in watch mode |
| `npm run dev:frontend` | Starts only the Next.js frontend dev server |
| `npm run build` | Builds backend (`dist/`) and frontend (`.next/`) for production |
| `npm run lint` | Runs ESLint across backend and frontend |
| `npm run typecheck` | Runs strict TypeScript checks (`tsc --noEmit`) across backend and frontend |
| `npm run test` | Runs backend Vitest + Supertest tests (frontend automated tests are not configured in Phase 1) |

---

## Running Services Individually

### Running Backend
```bash
cd backend
npm run dev
```
Health check endpoint: `GET http://localhost:5000/api/v1/health`

### Running Frontend
```bash
cd frontend
npm run dev
```
Preview routes:
- `/` — Main Welcome / Landing Screen
- `/login` — Login Page UI
- `/dashboard` — Owner Dashboard UI Preview
- `/kitchen` — Kitchen Display System (KDS) Preview
- `/menu` — Customer QR Menu Preview
- `/tables` — Table & QR Management Preview

---

## Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [Database Architecture & Tenant Isolation](docs/DATABASE.md)
- [API Conventions & Health Endpoint](docs/API.md)
- [Development Standards](docs/DEVELOPMENT.md)
