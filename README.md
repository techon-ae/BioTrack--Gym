# Biometric Mphasis — Enterprise Multi-Tenant Workforce & Biometric Management System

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
    Root[Biometric Mphasis Platform]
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

## 🔑 Quick Access & Seed Credentials

### 1. Super Admin Console

| Field | Value |
| :--- | :--- |
| **Login URL** | `http://localhost:5173/super-admin/login` (or `/super-admin`) |
| **Email (ID)** | `superadmin@mphasis.com` |
| **Password** | `Admin@123` |
| **Role** | `SUPER_ADMIN` (Master Root Session) |
| **Capabilities** | Provision companies, suspend/reactivate tenants, release device serials, configure tiers. |

### 2. Main Biometric Portal (Company Admin)

| Field | Value |
| :--- | :--- |
| **Login URL** | `http://localhost:5173/login` (or `/`) |
| **Corporate ID (Tenant Slug)** | `mphasis-demo` |
| **Username** | `admin` *(or `admin@mphasis.com`)* |
| **Password** | `Admin@123` |
| **Role** | `COMPANY_ADMIN` |
| **Active Branches** | **Bangalore HQ** (IST) & **Abu Dhabi Hub** (GST) |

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

### 1. Start Database Container
```bash
docker compose up -d
```

### 2. Apply Migrations
```bash
pnpm --filter @biometric/db db:migrate
```

### 3. Run Seed Script (Creates Super Admin & Bangalore/Abu Dhabi Branches)
```bash
pnpm --filter @biometric/db db:seed
```

### 4. Launch Drizzle Studio (Visual DB Browser)
```bash
pnpm --filter @biometric/db db:studio
```

---

## 🚀 Development, Typecheck & Build Commands

| Command | Purpose |
| :--- | :--- |
| **`pnpm dev`** | Starts all applications concurrently (`apps/api` on `:4000` and `apps/web` on `:5173`) |
| **`pnpm typecheck`** | Strict TypeScript check across all 6 workspace packages (`tsc --noEmit`) |
| **`pnpm build`** | Builds production packages and bundles Vite client (`dist/`) |
| **`pnpm --filter @biometric/web dev`** | Starts only the frontend Vite development server |
| **`pnpm --filter @biometric/api dev`** | Starts only the NestJS backend in watch mode |

---

*Biometric Mphasis Enterprise Edition • Version 3.2 • Multi-Tenant Architecture*
