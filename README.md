# Biometric Mphasis

> Biometric Attendance & Workforce Management Portal

A modular, high-performance monorepo built with **Turborepo**, **pnpm workspaces**, **React.js (Vite)** on the frontend, and **NestJS** on the backend.

---

## 🏗 Repository Architecture

```text
biometric-mphasis/
├── apps/
│   ├── api/                 # NestJS Backend Application
│   │   ├── src/
│   │   │   ├── common/      # Guards, Decorators (JWT Auth Guard, CurrentUser)
│   │   │   ├── database/    # Prisma database module & service
│   │   │   ├── modules/
│   │   │   │   └── auth/    # AuthModule (Login/Register/Logout/Me, DTOs, Cookie session)
│   │   │   ├── app.controller.ts  # Health check endpoint (/api/health)
│   │   │   ├── app.module.ts
│   │   │   └── main.ts      # NestJS Bootstrap with CORS, Cookies, & ValidationPipe
│   │   ├── .env.example     # Backend-specific environment template
│   │   └── package.json
│   │
│   └── web/                 # React.js SPA (Vite + Tailwind CSS)
│       ├── src/
│       │   ├── features/
│       │   │   └── auth/    # Auth Feature: Pages, Forms, Context, Hook, Service
│       │   ├── lib/         # API client with credentials: "include" (HTTP-Only cookies)
│       │   ├── App.tsx      # Routing with React Router (Protected routes)
│       │   └── main.tsx
│       ├── .env.example     # Frontend-specific environment template (VITE_* only)
│       └── package.json
│
├── packages/
│   ├── config/              # Shared TypeScript configurations (base, nest, react, node)
│   ├── db/                  # Prisma schema, migrations, seed, and PostgreSQL client
│   │   └── .env.example     # Database connection template
│   ├── shared/              # Shared types, validation schemas (Zod), and enums
│   └── ui/                  # Reusable UI component library (Button, Input, Card)
│
├── turbo.json               # Turborepo task pipeline configuration
├── pnpm-workspace.yaml      # Monorepo workspace definition
├── .env.example             # High-level environment reference
└── package.json             # Root monorepo scripts
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js**: `v20+` (tested on Node v22)
- **pnpm**: `v10+` or `v12+`
- **Git**

### 1. Installation

Install all workspace dependencies from the root:

```bash
pnpm install
```

### 2. Environment Configuration (Industry Standard)

Each app is isolated with its own scoped environment file to prevent secret leakage. Run the initialization script:

```bash
pnpm env:init
```

This automatically creates:
- `apps/api/.env` (Backend secrets: `DATABASE_URL`, `JWT_SECRET`, `COOKIE_NAME`, `WEB_URL`)
- `apps/web/.env` (Frontend public variables: `VITE_API_URL`, `VITE_PORT`)
- `packages/db/.env` (Prisma CLI & Studio: `DATABASE_URL`)

### 3. Generate Database Client

Generate the Prisma client:

```bash
pnpm db:generate
```

---

## 💻 Development Commands

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Start both backend (port 4000) and frontend (port 3000) in watch mode |
| `pnpm build` | Build all shared packages and applications via Turborepo |
| `pnpm typecheck` | Run TypeScript type checks across the entire monorepo |
| `pnpm db:studio` | Open interactive visual database browser at `http://localhost:5555` |
| `pnpm db:generate` | Regenerate Prisma client after schema changes |
| `pnpm env:init` | Initialize local `.env` files from templates |

---

## 🔐 Authentication Module

- **HTTP-Only Cookies**: JWT tokens are securely issued in encrypted `access_token` cookies with `httpOnly: true, sameSite: 'lax'`.
- **XSS Protection**: Frontend JavaScript cannot read the token, making token theft via XSS impossible.
- **DTO Validation**: All incoming requests are validated using NestJS DTO classes and `class-validator`.
- **Visual DB**: View and manage user accounts with `pnpm db:studio`.
