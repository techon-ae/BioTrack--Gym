# Biometric Mphasis

> Biometric Attendance & Workforce Management Portal

A high-performance, modular monorepo built with **Turborepo**, **pnpm workspaces**, **React.js (Vite)** on the frontend, and **NestJS** on the backend.

---

## 🏗 Repository Architecture

```text
biometric-mphasis/
├── apps/
│   ├── api/                 # NestJS backend application
│   │   ├── src/
│   │   │   ├── modules/
│   │   │   │   └── auth/    # Authentication module (JWT, Guards, DTOs, Service)
│   │   │   ├── prisma/      # Prisma database connection service
│   │   │   ├── app.controller.ts  # Health check endpoint (/api/health)
│   │   │   ├── app.module.ts
│   │   │   └── main.ts      # Bootstrap with CORS & ValidationPipe
│   │   └── package.json
│   │
│   └── web/                 # React.js SPA (Vite + Tailwind CSS)
│       ├── src/
│       │   ├── features/
│       │   │   └── auth/    # Auth UI: Pages, Forms, Context, Hook, Service
│       │   ├── lib/         # API client & fetch wrappers
│       │   ├── App.tsx      # Routing with React Router (Protected routes)
│       │   └── main.tsx
│       └── package.json
│
├── packages/
│   ├── config/              # Shared TypeScript configurations (base, nest, react, node)
│   ├── db/                  # Prisma schema, migrations, and PostgreSQL client
│   ├── shared/              # Shared types, validation schemas (Zod), and enums
│   └── ui/                  # Reusable UI component library (Button, Input, Card)
│
├── turbo.json               # Turborepo task pipeline configuration
├── pnpm-workspace.yaml      # Monorepo workspace definition
├── .env.example             # Environment configuration template
└── package.json
```

---

## 🚀 Getting Started

### Prerequisites

Ensure you have the following installed on your machine:
- **Node.js**: `v20+` (tested on Node v22)
- **pnpm**: `v10+` or `v12+`
- **Git**

### 1. Installation

Install all workspace dependencies from the root:

```bash
pnpm install
```

### 2. Environment Configuration

Copy the example environment configuration:

```bash
cp .env.example .env
```

Key environment variables:
| Variable | Description | Default |
| :--- | :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://postgres:postgres@localhost:5432/biometric?schema=public` |
| `API_PORT` | NestJS HTTP server port | `4000` |
| `JWT_SECRET` | Secret key for signing JWT tokens | `biometric-mphasis-super-secret-key` |
| `WEB_URL` | React client URL for CORS | `http://localhost:3000` |

### 3. Generate Database Client

Generate the Prisma client:

```bash
pnpm db:generate
```

---

## 💻 Development Commands

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Start both frontend (port 3000) and backend (port 4000) in watch mode |
| `pnpm build` | Build all shared packages and applications via Turborepo |
| `pnpm typecheck` | Run TypeScript type checks across the entire monorepo |
| `pnpm lint` | Run linters across workspace packages |

---

## 🔐 Authentication Module

The initial setup includes end-to-end authentication:

### Backend (NestJS — `apps/api`)
- `POST /api/auth/register` — User registration with bcrypt password hashing and DTO validation
- `POST /api/auth/login` — User authentication returning signed JWT token
- `GET /api/auth/me` — Protected endpoint guarded by `JwtAuthGuard` returning user profile
- `GET /api/health` — Service health status probe

### Frontend (React.js — `apps/web`)
- **State Management**: `AuthContext` with `useAuth()` hook managing session persistence in `localStorage`
- **Protected Routing**: `ProtectedRoute` component redirecting unauthenticated users to `/login`
- **Validation**: Client-side Zod validation with friendly inline error handling
- **UI**: Clean sign-in & register views with responsive Tailwind CSS styling

