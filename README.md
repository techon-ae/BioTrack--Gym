# Biometric Mphasis

> Biometric Attendance & Workforce Management Portal

A modular, high-performance monorepo built with **Turborepo**, **pnpm workspaces**, **React.js (Vite)** on the frontend, and **NestJS** on the backend, with **Drizzle ORM** & **PostgreSQL** for the database layer.

---

## 🏗 Repository Architecture

```text
biometric-mphasis/
├── apps/
│   ├── api/                 # NestJS Backend Application
│   │   ├── src/
│   │   │   ├── common/      # Guards, Decorators (JWT Auth Guard, CurrentUser)
│   │   │   ├── database/    # Drizzle database module & service
│   │   │   ├── modules/
│   │   │   │   └── auth/    # AuthModule (Login/Register/Logout/Me, DTOs, Cookie session)
│   │   │   ├── app.controller.ts  # Health check endpoint (/api/health)
│   │   │   ├── app.module.ts
│   │   │   └── main.ts      # NestJS Bootstrap with CORS, Cookies, & ValidationPipe
│   │   ├── .env.example     # Backend secrets (DATABASE_URL, JWT_SECRET, COOKIE_NAME, etc.)
│   │   └── package.json
│   │
│   └── web/                 # React.js SPA (Vite + Tailwind CSS)
│       ├── src/
│       │   ├── features/
│       │   │   └── auth/    # Auth Feature: Pages, Forms, Context, Hook, Service
│       │   ├── lib/         # API client with credentials: "include" (HTTP-Only cookies)
│       │   ├── App.tsx      # Routing with React Router (Protected routes)
│       │   └── main.tsx
│       ├── .env.example     # Frontend public variables (VITE_API_URL, VITE_PORT)
│       └── package.json
│
├── packages/
│   ├── config/              # Shared TypeScript configurations (base, nest, react, node)
│   ├── db/                  # Drizzle ORM schema, SQL migrations, and PostgreSQL client
│   ├── shared/              # Shared types, validation schemas (Zod), and enums
│   └── ui/                  # Reusable UI component library (Button, Input, Card)
│
├── turbo.json               # Turborepo task pipeline configuration
├── pnpm-workspace.yaml      # Monorepo workspace definition
└── package.json             # Root monorepo scripts
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js**: `v20+` (tested on Node v22)
- **pnpm**: `v10+` or `v12+`
- **PostgreSQL**: Local, Docker (`docker compose up -d`), Neon DB, or Supabase

### 1. Installation

Install all workspace dependencies from the root:

```bash
pnpm install
```

### 2. Environment Configuration (Only 2 Files!)

You only ever need **two** `.env` files in the whole project:
1. `apps/api/.env` (Backend: Database URL + Secrets)
2. `apps/web/.env` (Frontend: Client URLs)

Initialize both with one command:

```bash
pnpm env:init
```

*(Drizzle Kit and database CLI tools automatically read `DATABASE_URL` directly from `apps/api/.env`)*

### 3. Push Database Schema

Apply the Drizzle schema directly to your PostgreSQL database:

```bash
pnpm db:push
```

Or generate and run standard SQL migration files:

```bash
pnpm db:generate
pnpm db:migrate
```

---

## 💻 Development Commands

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Start both backend (port 4000) and frontend (port 3000) concurrently |
| `pnpm build` | Build all shared packages and applications via Turborepo |
| `pnpm typecheck` | Run TypeScript type checks across the entire monorepo |
| `pnpm db:studio` | Open Drizzle Studio visual browser at `https://local.drizzle.studio` |
| `pnpm db:push` | Push schema changes directly to PostgreSQL |
| `pnpm db:generate` | Generate typed `.sql` migration files in `packages/db/drizzle/` |
| `pnpm db:migrate` | Execute pending SQL migrations against PostgreSQL |
| `pnpm env:init` | Initialize local `.env` files from templates |

---

## 🔐 Authentication Module

- **HTTP-Only Cookies**: JWT tokens are securely issued in encrypted `access_token` cookies with `httpOnly: true, sameSite: 'lax'`.
- **XSS Protection**: Frontend JavaScript cannot read the token, making token theft via XSS impossible.
- **DTO Validation**: All incoming requests are validated using NestJS DTO classes and `class-validator`.
- **Visual DB**: View and manage user accounts with `pnpm db:studio`.
