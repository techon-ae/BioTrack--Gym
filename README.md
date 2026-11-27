# BioTrack — Enterprise Multi-Tenant Workforce & Biometric Management System

> Production-grade monorepo powered by **Turborepo**, **pnpm workspaces**, **React 19 (Vite)** on the frontend, **NestJS** on the backend, **PostgreSQL 16**, **Drizzle ORM**, **Zustand**, and **Radix UI** primitives.

---

## Table of Contents
1. [Core Architectural Guidelines (Radix UI First)](#-core-architectural-guidelines-radix-ui-first)
2. [Dual Portal System Overview](#-dual-portal-system-overview)
3. [Quick Access & Seed Credentials](#-quick-access--seed-credentials)
4. [Monorepo Directory & Package Structure](#-monorepo-directory--package-structure)
5. [Frontend State Management (Zustand Store)](#-frontend-state-management-zustand-store)
6. [Shared Reusable Component Library (`@biometric/ui`)](#-shared-reusable-component-library-biometricui)
7. [Multi-Branch Architecture (Bangalore HQ & Abu Dhabi Hub)](#-multi-branch-architecture-bangalore-hq--abu-dhabi-hub)
8. [Backend API, Push Listener & Swagger Documentation](#-backend-api-push-listener--swagger-documentation)
9. [Database Workflows (PostgreSQL & Drizzle ORM)](#-database-workflows-postgresql--drizzle-orm)
10. [Development, Typecheck & Build Commands](#-development-typecheck--build-commands)

---

## 💎 Core Architectural Guidelines (Radix UI First)

> [!IMPORTANT]
> **MANDATORY RULE FOR ALL UI DEVELOPMENT:**
> **First Priority: Radix UI via `@biometric/ui`**
>
> All UI features across both the Main Biometric Portal and the Super Admin Console must strictly import reusable accessible primitives from `@biometric/ui`. Never write raw, unstyled modals, dropdowns, tabs, or third-party CSS overlays in page components.

### Why Radix UI + Tailwind?
1. **100% WAI-ARIA Accessible**: Focus trapping, screen reader compliance, keyboard arrow navigation, and `Escape` key dismissal work out of the box.
2. **Headless & Zero Runtime CSS Overhead**: Styled with Tailwind CSS without heavy third-party CSS bundles.
3. **Dual Theme Support**: Every component accepts a `dark` prop (`dark={true}`) so it renders with crisp slate/white styling in the Main Portal or high-contrast control-room styling in the Super Admin Console.
4. **Single Source of Truth**: Changes made inside `packages/ui` automatically propagate across all portals.

---

## 🏛 Dual Portal System Overview

The system features two completely separated, production-ready operational portals:

```mermaid
flowchart TD
    Root[BioTrack Platform]
    Root --> SA[Super Admin Master Console\n/super-admin]
    Root --> MP[Main Biometric Portal\n/dashboard]

    SA --> SA_Tenants[Tenant Provisioning & Suspension]
    SA --> SA_Fleet[Hardware Serial Allocation & Port 4370]
    SA --> SA_Plans[Subscription Tiers & Quota Enforcement]
    SA --> SA_Audit[Master RLS Audit Trail]

    MP --> MP_Branch[Branch Switcher: Bangalore HQ & Abu Dhabi Hub]
    MP --> MP_Stream[Live Biometric Punch Stream]
    MP --> MP_Table[TanStack Table Log with Pagination]
    MP --> MP_Terminals[Hardware Terminal Status Cards]
    MP --> MP_Staff[Employee Directory & Biometrics]
```

### 1. Main Biometric Portal (`/dashboard`)
* **Theme**: Modern Enterprise Light Slate (`bg-white/95` and `bg-slate-50/90`) with Corporate Cobalt Blue active pills.
* **Layout**: Left collapsible sidebar (`w-20` to `w-68`) + Top global navigation header + Dynamic main body workspace.
* **Multi-Branch Operations**: Segmented branch switcher allowing instantaneous filtering between **All Branches**, **Bangalore HQ (IST)**, and **Abu Dhabi Hub (GST)**.
* **Telemetry**: Live biometric punch stream, employee directory, and department attendance rosters.

### 2. Super Admin Master Console (`/super-admin`)
* **Theme**: System Control Room Graphite (`bg-slate-950` and `bg-slate-900`) with high-contrast emerald and blue status indicators.
* **Layout**: Left collapsible sidebar (`w-20` to `w-68`) + Top root master header + Dynamic multi-tab workspace.
* **Core Capabilities**:
  * Client Company provisioning with starter Admin credentials and automatic rule sets.
  * Instant company suspension and reactivation (with real-time session termination).
  * Unbinding locked hardware terminal serial numbers via Radix UI modal.
  * Global hardware fleet tracking on Push Port 4370 TCP.
  * Master PostgreSQL Row-Level Security (RLS) audit trails.

---

## ⚡ One-Click Docker Setup (Recommended)

Run the entire system (Database + Auto-Migrations + Auto-Seeding + Backend API + Frontend Portal) in one command:

```bash
# 1. Clone the repository
git clone https://github.com/techon-ae/Biometric.git
cd Biometric

# 2. Build and run all services in Docker
docker compose up --build
```

- **Frontend Portal**: [http://localhost:3000](http://localhost:3000)
- **Backend API**: [http://localhost:4000/api](http://localhost:4000/api)
- **Interactive Swagger Docs**: [http://localhost:4000/api/docs](http://localhost:4000/api/docs)
- **API Health Check**: [http://localhost:4000/api/health](http://localhost:4000/api/health)

---

## 🔑 Quick Access & Seed Credentials

Sign in with the email below. All test accounts share the password `admin123`:

| Role | Email | Password | What It Demonstrates |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `superadmin@mphasis.com` | `admin123` | Root master control room (`/super-admin`). Multi-tenant provisioning & device licenses. |
| **Company Admin** | `admin@mphasis.com` | `admin123` | Master Superuser. Full access to all 7 Areas, Settings Hub, and Role Permissions RBAC. |
| **Branch Admin** | `branchadmin@mphasis.com` | `admin123` | Scoped to **Abu Dhabi Hub**. Locked branch switcher; hardware and workforce management. |
| **HR Admin** | `hradmin@mphasis.com` | `admin123` | Workforce directory, shift rosters, policy rules. Hardware terminals hidden. |
| **Dept Manager** | `manager@mphasis.com` | `admin123` | Technology & Operations HOD. Department team staff, attendance, approvals. |
| **Staff Employee** | `employee@mphasis.com` | `admin123` | Employee Self-Service Portal (**John Doe**). Personal clock-in, punches, shift schedule. |

---

## 📂 Monorepo Directory & Package Structure

```text
Biometric/
├── apps/
│   ├── api/                      # NestJS REST API, JWT auth, Swagger, Port 4370 push listener
│   │   ├── src/
│   │   │   ├── modules/auth/     # JWT authentication & session management
│   │   │   ├── modules/super-admin/ # Master multi-tenant control room API
│   │   │   ├── database/         # Drizzle connection pool provider
│   │   │   └── main.ts           # Global validation, CORS, cookie parser, Swagger
│   │   └── package.json
│   │
│   └── web/                      # React 19 + Vite Single Page Application
│       ├── src/
│       │   ├── features/auth/    # Main portal pages (DashboardPage, LoginPage)
│       │   ├── features/super-admin/ # Super admin console (SuperAdminDashboardPage, CreateCompanyModal)
│       │   ├── stores/useUiStore.ts  # Zustand global UI store with localStorage persistence
│       │   ├── lib/api-client.ts # HTTP client with automatic cookie handling
│       │   └── App.tsx           # React Router route registry
│       └── package.json
│
├── packages/
│   ├── ui/                       # Centralized Reusable Component Library
│   │   ├── src/
│   │   │   ├── components/
│   │   │   │   ├── dialog.tsx    # Radix UI Dialog primitive
│   │   │   │   ├── dropdown-menu.tsx # Radix UI Dropdown Menu primitive
│   │   │   │   ├── tabs.tsx      # Radix UI Tabs primitive
│   │   │   │   ├── data-table.tsx# TanStack Table v8 engine
│   │   │   │   └── toaster.tsx   # Sonner toast provider
│   │   │   └── index.tsx         # Barrel exports (Button, Input, Card, Badge, Lucide icons)
│   │   └── package.json
│   │
│   ├── db/                       # Drizzle ORM schemas, migrations & database seeds
│   │   ├── src/
│   │   │   ├── schema/           # Multi-tenant tables: organizations, branches, users, punches
│   │   │   ├── client.ts         # PostgreSQL pool client
│   │   │   └── seed.ts           # Idempotent seed script with bcrypt hashing
│   │   └── drizzle/              # Production SQL migration files
│   │
│   ├── shared/                   # Cross-platform TypeScript interfaces, Zod schemas, DTOs
│   └── config/                   # Shared TypeScript and compiler configurations
│
├── docker-compose.yml            # Local PostgreSQL 16 Alpine container
├── pnpm-workspace.yaml           # Monorepo boundary definitions
└── turbo.json                    # Turborepo task pipeline & caching
```

---

## ⚡ Frontend State Management (Zustand Store)

Located at [`apps/web/src/stores/useUiStore.ts`](file:///c:/Users/muham/Desktop/WORK/Biometric/apps/web/src/stores/useUiStore.ts):

* **`selectedBranch`**: `"ALL" | "BANGALORE" | "ABU_DHABI"` — Dynamically filters biometric punch telemetry, terminal status, and staff counts in real time.
* **`isSidebarCollapsed`**: `boolean` — Toggles between full sidebar (`w-68`) and compact icon dock (`w-20`).
* **`activeTab`**: Tracks the active navigation view.
* **`searchQuery`**: Instant keyword search for employee codes, names, departments, and devices.
* **`soundEnabled`**: Toggles audio alerts on verified biometric punches.
* **Persistence**: Backed by `persist()` middleware from `zustand/middleware` saving to `localStorage` under `biometric-mphasis-ui-store`.

---

## 📦 Shared Reusable Component Library (`@biometric/ui`)

Every component can be imported in any application:

```tsx
import {
  // Radix UI Primitives
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,

  // TanStack Table Engine
  DataTable,
  type ColumnDef,

  // Notifications
  toast,

  // Form & Layout Elements
  Button,
  Input,
  Select,
  Card,
  Badge,

  // Lucide SVG Icons
  Fingerprint,
  Cpu,
  Building2,
  Users,
} from "@biometric/ui";
```

### Clean Vector Icon Standard (Zero Emojis Policy)
Every icon across both portals strictly uses vector SVGs from **`lucide-react`** re-exported via `@biometric/ui`. Zero emojis are permitted in production source code.

---

## 🏢 Company Structure Architecture (Area A)

The company hierarchy consists of **Branches**, **Departments**, and **Designations (Job Titles)**:

| Screen | Required Fields | Atomic Transaction & Rules |
| :--- | :--- | :--- |
| **Branches** | `branch name`, `username`, `password` | 1. Checks subscription `max_branches` plan limit under company row lock.<br/>2. Copies `default_timezone` from the company.<br/>3. Creates `Branch` and `BRANCH_ADMIN` user in **one atomic database transaction**.<br/>4. Enforces branch name unique per company. |
| **Departments** | `name`, `select branch`, `select HOD` | 1. Requires an active branch.<br/>2. Department name is unique per branch.<br/>3. HOD left empty initially (before employees exist).<br/>4. **Safety Rule**: When assigning HOD, the employee must belong to this same department. Moving HOD to another department is blocked. |
| **Designations** | `name`, `select departments`, `select branches` | 1. Job title unique per company.<br/>2. **Safety Rule**: A designation with no links cannot be assigned to anyone; it must be linked in `designation_departments` and `designation_branches`. |
| **Deactivation** | `is_active = false` | Deleting items in use is blocked by foreign key constraints (`onDelete: "restrict"`). Safe deactivation sets `is_active = false`. |

---

## 📡 Backend API, Push Listener & Swagger Documentation

The NestJS backend runs on port 4000:

* **Interactive Swagger UI**: Explore and test all endpoints at:
  ```text
  http://localhost:4000/api/docs
  ```
* **Swagger Tags**:
  * `Authentication`: User sign-in, profile, and logout.
  * `Super Admin Console`: Multi-tenant company provisioning, suspension, and device license management.
  * `Health`: System uptime and database latency probe (`/api/health`).
* **Push Hardware Listener**: Listens on **Port 4370 TCP** for real-time biometric terminal telemetry.

---

## 🗄 Database Workflows (PostgreSQL & Drizzle ORM)

### 1. Start Database Container (DB Only)
```bash
pnpm docker:db-only
```

### 2. Apply Schema Changes
```bash
pnpm db:push
```

### 3. Run Seed Script
```bash
pnpm db:seed        # only the Super Admin (set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD)
pnpm db:seed:demo   # local testing: also the demo company and its logins (password admin123)
```

### 4. Launch Drizzle Studio (Visual DB Browser)
```bash
pnpm --filter @biometric/db db:studio
```

---

## 🐳 Docker Architecture & Production Deployment

The project includes an **enterprise-grade multi-container Docker configuration** that runs the entire platform identically in local development, client testing, and production VPS environments:

```mermaid
flowchart TD
    Browser[User Browser / Client]
    Terminals[Biometric Hardware Readers\nPort 4370 TCP/UDP]

    subgraph DockerCompose["Docker Compose Stack (docker-compose.yml)"]
        Web[4. web (React SPA + Nginx)\nPort 3000 -> 80]
        API[3. api (NestJS REST Engine)\nPort 4000 & 4370]
        Init[2. db-init (Schema Push & Role Seeding)\nRuns once on boot]
        DB[(1. postgres\nPostgreSQL 16 Alpine\nPort 5432)]

        Web -- "Reverse Proxy: /api/*" --> API
        Init -- "Pushes schema & seeds" --> DB
        API -- "DATABASE_URL" --> DB
        API -- "Waits for completion" --> Init
    end

    Browser -- "HTTP :3000" --> Web
    Terminals -- "TCP/UDP :4370" --> API
```

### The 4 Docker Services Explained

| Service | Container Name | Role & Purpose |
| :--- | :--- | :--- |
| **`postgres`** | `biometric-postgres` | Official PostgreSQL 16 Alpine database with health checks and persistent storage volume (`postgres_data`). |
| **`db-init`** | `biometric-db-init` | Runs automatically after Postgres is healthy. Pushes the Drizzle schema and creates the first Super Admin (no company). Once complete, it shuts down cleanly. |
| **`api`** | `biometric-api` | Multi-stage NestJS backend container. Exposes port `4000` (REST API & Swagger) and port `4370` (ZKTeco Biometric Terminal listener). |
| **`web`** | `biometric-web` | Production Nginx container serving compiled React SPA assets on port `3000`. Acts as a **Reverse Proxy** forwarding all `/api/` calls to the `api` container. |

### Why This Architecture is Production-Proof

1. **Zero CORS Issues**: The Nginx reverse proxy routes both frontend pages and backend `/api/` endpoints from the same origin.
2. **Zero 404s on Refresh**: `apps/web/nginx.conf` uses `try_files $uri $uri/ /index.html;` so deep links (`/dashboard`, `/employees`, `/branches`) refresh seamlessly.
3. **Hardware Socket Exposed**: Port `4370/tcp` and `4370/udp` are mapped so physical biometric clocks in physical branches can stream clock-ins directly to the container.
4. **Instant Cloud Database Switch**: To switch from local containerized Postgres to an enterprise cloud database (e.g., **AWS RDS**, **Supabase**, or **Neon**):
   - Simply set `DATABASE_URL="postgresql://user:pass@your-cloud-db.com:5432/biometric"` in your `.env`.
   - The API connects to the cloud database automatically with **zero code modifications**.

---

## 🚀 Development, Typecheck & Build Commands

| Command | Purpose |
| :--- | :--- |
| **`pnpm dev`** | Starts all applications concurrently (`apps/api` on `:4000` and `apps/web` on `:3000`) |
| **`pnpm start:fresh`** | Full local bootstrap: inits `.env`, boots DB, pushes schema, seeds demo roles, starts dev servers |
| **`pnpm typecheck`** | Strict TypeScript check across all 6 workspace packages (`tsc --noEmit`) |
| **`pnpm build`** | Builds production packages and bundles Vite client (`dist/`) |
| **`pnpm --filter @biometric/web dev`** | Starts only the frontend Vite development server |
| **`pnpm --filter @biometric/api dev`** | Starts only the NestJS backend in watch mode |

---

*BioTrack Enterprise Edition • Version 3.2 • Multi-Tenant Architecture*
