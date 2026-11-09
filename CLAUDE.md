# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Multi-tenant workforce & biometric attendance system ("Biometric Mphasis"). pnpm + Turborepo monorepo (Node 22, pnpm 12.16.1): NestJS 11 API, React 19 + Vite 6 + Tailwind 4 SPA, PostgreSQL 16 via Drizzle ORM.

| Package | Name | Role |
| :--- | :--- | :--- |
| `apps/api` | `@biometric/api` | NestJS REST API (global prefix `/api`, port 4000, Swagger at `/api/docs`) |
| `apps/web` | `@biometric/web` | SPA (dev port 3000, Vite proxies `/api` → `localhost:4000`) |
| `packages/db` | `@biometric/db` | Drizzle schema, client, `withTenant`, seed/migration scripts |
| `packages/shared` | `@biometric/shared` | Enums (`Role`), `DEFAULT_ROLE_PERMISSIONS`, types, validation, timezone helpers |
| `packages/ui` | `@biometric/ui` | Radix-based component library + re-exported lucide icons/sonner toast/TanStack table |
| `apps/worker` | `@biometric/worker` | Pull worker process (no HTTP): polls PULL devices of every company |
| `packages/punch-core` | `@biometric/punch-core` | Shared punch logic (`storePunches`, `localToUtc`, `PullDriver` types) used by the API and the worker |
| `packages/config` | `@biometric/config` | Shared tsconfig bases (`tsconfig.nest/react/node.json`) |

## Commands

```bash
pnpm start:fresh        # env:init -> postgres container -> db:push -> db:seed -> dev (first-time local setup)
pnpm dev                # turbo build, then dev servers in parallel (api :4000, web :3000)
pnpm typecheck          # tsc --noEmit in every package (also the husky pre-commit hook and the CI gate)
pnpm build              # turbo build (CI runs typecheck then build)
pnpm --filter @biometric/api dev     # API only (nest start --watch)
pnpm --filter @biometric/web dev     # web only

pnpm docker:db-only     # just Postgres (localhost:5432, postgres/password123, db `biometric`)
pnpm docker:up          # full stack: postgres -> db-init (push+seed) -> api -> web(nginx :3000)
pnpm db:push            # sync Drizzle schema to DB (what docker/start:fresh use)
pnpm db:generate        # create a new drizzle-kit migration in packages/db/drizzle
pnpm db:seed            # builds @biometric/db first, then runs dist/seed.js
pnpm db:studio
```

- **No test runner exists.** Checks are `pnpm typecheck` and `pnpm lint` (root ESLint 9 flat config, `eslint.config.mjs`; ~37 `any` warnings remain, 0 errors). The pre-commit hook runs lint-staged then typecheck; CI runs typecheck, lint, build. `packages/db/src/test-isolation.ts` is a manual RLS script, not a test suite.
- Setup: `pnpm env:init` copies `apps/*/.env.example` to `.env`. Use `127.0.0.1`, not `localhost`, in `DATABASE_URL` (IPv6 ECONNREFUSED on Windows).
- `@biometric/db`, `@biometric/shared` and `@biometric/punch-core` are consumed from **built `dist/`** output. After editing them, rebuild (`pnpm build`, or `pnpm --filter @biometric/db build`) before the API/web see the change; `pnpm dev` does this once up front but does not watch them.
- Seed logins (corporate ID `mphasis-demo`, password `admin123`): `admin` (COMPANY_ADMIN), `branchadmin`, `hradmin`, `manager`, `employee`. Super admin: `superadmin@mphasis.com` / `admin123`. The seed script is idempotent.

## Architecture

### Two separate auth realms
- **Tenant users**: `AuthService.login` takes corporate ID (= `organizations.slug`), username/email, password. Handles suspended/cancelled orgs, 5-failed-attempt 15-min lockout, a `sessions` row (SHA-256 token hash) and an `audit_logs` entry. JWT goes in the `access_token` HttpOnly cookie (Bearer header also accepted). `corporateId` is required. Passport strategy `jwt` (`JwtAuthGuard`) runs one joined query per request (user + org + session): inactive users, SUSPENDED/CANCELLED orgs and revoked/expired sessions get 401; logout revokes the session. It attaches effective `permissions`. `JWT_SECRET` comes from `common/config/jwt-secret.ts` (throws in production if unset).
- **Super admin**: separate module, table (`superAdmins`), cookie (`super_admin_token`), Passport strategy `super-admin-jwt`, and a payload flag `isSuperAdmin`. Both realms share `JWT_SECRET`. The web app mirrors this with two providers/route trees in `App.tsx` (`/super-admin/*` vs `/login` + `/`).

### RBAC
Roles come from `Role` in `@biometric/shared`. Permissions are per module and per action: each of the 20 modules in `PERMISSION_MODULES` (`packages/shared/src/permissions.ts`: branches, departments, designations, employees, employee_groups, devices, shifts, break_policies, timetables, shift_assignments, punches, users, policy_rules, audit_logs and more) has its own create / read / update / delete flags. There are no combined flags. Effective permissions = hardcoded full access for `COMPANY_ADMIN`, else the per-org `rolePermissions.permissions` jsonb, else `DEFAULT_ROLE_PERMISSIONS`; a row that only has the old `can_*` columns is converted on read (`apps/api/src/common/permissions/role-permissions.mapper.ts`). Modules marked `enforced: false` (PINs, daily attendance, leave, overtime, reports) only gate the UI; broadcasts is enforced by `MessagesController`. The web gates sidebar, header buttons and row actions with `can(module, action)` from `usePermissions`. Controllers use `PermissionsGuard` with `@RequirePermission([module, action], ...)` (any-of) / `@RequireRoles(...)`; every route names its own module and action. Saving or resetting a role is `PATCH /users/roles/:role/permissions` with `{modules}` and `POST .../reset`; only `COMPANY_ADMIN` may do that, and its own rights are locked. BRANCH_ADMIN is locked to its `branchId` (cannot create branches or deactivate designations) and may create only HR_ADMIN, MANAGER and EMPLOYEE accounts, forced into its own branch; only COMPANY_ADMIN manages COMPANY_ADMIN accounts.

### Multi-tenancy and RLS
Every domain table carries `organization_id` with an RLS policy `tenant_isolation_<table>` on `current_setting('app.organization_id')`. The policy is **fail-open when unset** (login and super-admin run unscoped on purpose). The API connects as the restricted `app` role via `APP_DATABASE_URL` (without it, it warns and uses owner `DATABASE_URL`, which bypasses RLS). `TenantContextInterceptor` wraps each authenticated request in `runWithTenant(orgId, ...)` (AsyncLocalStorage in `packages/db/src/client.ts`); the tenant-aware pool sets `app.organization_id` per connection. After `db:push`, run `pnpm db:rls` (roles, grants, policies; `start:fresh` and Docker `db-init` do it). Still filter by `organization_id` in queries as defense in depth.

### API structure
Feature modules under `apps/api/src/modules/{auth,super-admin,organization,employees,users}`, each with controller/service/module/`dto/`. Large services are split by sub-domain (organization → branches/departments/designations, employees → employee-groups). Services query Drizzle directly via `DatabaseService.db` (no repository layer). `@biometric/db` re-exports `eq, and, or, not, sql, desc, asc, inArray` — import operators from there so versions match. Global `ValidationPipe` is `whitelist + forbidNonWhitelisted + transform`, so DTOs need class-validator decorators on every accepted field. A global `ThrottlerGuard` limits to 100 req/min. Per-client IP: `main.ts` sets Express `trust proxy` (`TRUST_PROXY` hops, default 1 in production behind nginx) so the limit is not shared by everyone behind the proxy. New controllers should add `@ApiTags` matching the tags registered in `main.ts`.

Domain rules (documented in README, enforced in services): branch creation checks the plan's `max_branches` under a company row lock and creates the branch plus its `BRANCH_ADMIN` user in one transaction; department names unique per branch; designations must be linked via `designation_departments`/`designation_branches`; FKs use `onDelete: restrict`, so deactivate with `is_active = false` rather than delete.

ZKTeco push (ADMS) is implemented for **device messages only** in `apps/api/src/modules/device-push`: plain HTTP on the API port (`GET /iclock/cdata`, `GET /iclock/getrequest`, `POST /iclock/devicecmd`, outside the `/api` prefix, throttling skipped, devices identified by serial number). `message_deliveries` is the command queue (PENDING until the device acks, then SENT or FAILED); all wire format is in `zk-protocol.ts` and is unconfirmed against real firmware. These routes do not ingest attendance: punches arrive through `POST /api/device/punches` or the pull worker (see Punch collection below), and `POST /iclock/cdata` (ATTLOG upload) is not handled. Unlike punch push, the ADMS protocol has no secret, so a device is identified by serial number only. Try it without hardware with `pnpm device:simulate --sn <SERIAL>`.

### Punch collection (`modules/punches`)
Devices push punches to the public `POST /api/device/punches` (generic JSON: serial + secret + punches with device-local times). `storePunches` (in `packages/punch-core`) is the single entry for every source; the API's `PunchIngestService` only authenticates a push by serial and bcrypt secret hash (secret shown once on device create / `POST /devices/:id/rotate-secret`), then runs inside `runWithTenant`, converts local time with the branch time zone (`packages/punch-core/src/local-time.ts`), inserts with `ON CONFLICT DO NOTHING` on `(device_id, device_pin, punched_at)`, links PIN to employee (unmatched punches are kept with null employee), queues the employee-day in `attendance_recalc_queue`, and updates `last_seen_at`. CANCELLED companies are refused; SUSPENDED still store punches. DB rules: `punches_source_shape_chk` CHECK, and trigger `punches_append_only_trg` (created by `db:rls`: no DELETE, only `employee_id` may be UPDATEd), so devices with punches cannot be deleted. `GET /api/punches` is paged and needs `canViewPunches`, `canManageWorkforce` or `canManageDevices` (BRANCH_ADMIN sees only its branch); `GET /api/punches/mine` returns the signed-in employee's own punches. A rate-limited bcrypt cache (5 min) avoids re-hashing on every push. PULL devices are read by a separate process: `apps/worker` (`node dist/index.js`, `pnpm dev:worker`, compose service `worker`, own Dockerfile and `.env`) runs `PullScheduler`, which claims due PULL devices of all companies (`FOR UPDATE SKIP LOCKED` + `devices.pull_lease_until`), calls the driver for `devices.protocol` (`ZKTECO_PULL` via `node-zklib`, port 4370), and feeds `storePunches(..., "DEVICE_PULL")`; failures go to `last_sync_error` with a 5 min backoff. Env: `PULL_INTERVAL_SECONDS`, `PULL_CONCURRENCY`, `PULL_TIMEOUT_MS`. Adding a brand = a new `PullDriver` in `apps/worker/src/` registered in `index.ts` (or a push adapter calling `ingest`). The ZKTeco driver has not been tested against real hardware, and the README's 4370 listener does not exist (4370 is where the server connects out to devices). The Dashboard Hub overview and Employee dashboard still use mock punches.

### Database package
Schema is split per domain in `packages/db/src/schema/*` (organizations, users/auth, employees, devices, schedules, attendance, rules, requests) with enums in `enums.ts`. `packages/db/DATABASE_SPEC_V3.md` is the design spec. There is a single migration, `drizzle/0000_romantic_tyger_tiger.sql`; `reset-migrate.ts` is a destructive helper that **drops the `public` schema** and replays that hard-coded file. `createDbConnection` auto-enables SSL for supabase/neon/`sslmode=require` URLs.

### Frontend
Feature-folder layout `apps/web/src/features/<feature>/{components,services,pages,context,hooks}`. All HTTP goes through `lib/api-client.ts` (`credentials: "include"`, base `VITE_API_URL` or `/api`, throws `ApiError`, and also errors if a 200 returns HTML). Per-feature `*.service.ts` files wrap it. Server state uses TanStack Query (`lib/query-client.ts`) in feature hooks (`useDevices`, `useOrganization`, `useEmployees`, `useUsers`, `usePermissions`) that return props objects for views/modals, so `DashboardPage` stays a thin composer. Employees list is server-paginated (`{items,total,page,pageSize}`, `DataTable` `serverPagination`); pickers use `GET /employees/options` (capped 1000). New large lists should follow this pattern. `DashboardPage` renders views by `useUiStore().activeTab` (not by URL route); the Zustand store persists `selectedBranch`, `isSidebarCollapsed`, `closedNavSections` and `soundEnabled` to localStorage key `biometric-mphasis-ui-store`.

### UI conventions (from README, mandatory)
Import modals, dropdowns, tabs, tables, toasts, buttons, cards and icons from `@biometric/ui`; don't hand-roll overlays in pages. `packages/ui/src` has one file per component under `components/`, re-exported from `index.tsx`; new shared components go there. Lucide also exports a `Badge` icon, so re-export our own components by name (not `export *`) to keep them winning.

Reuse before writing markup (new code must follow this; migrate old screens as you touch them):
- Forms: use `Input` / `Select`, or wrap any other control in `FormField` (label, required marker, error, hint). Don't write raw `<label>`, `<input>` or `<select>` with hand-copied classes.
- Page title row: `PageHeader`. KPI tiles: `StatCard`. Empty lists/panels: `EmptyState`. Initials circles: `Avatar`. Loading placeholders: `Skeleton`. Confirm/delete prompts: `ConfirmDialog`.
- Device online/offline logic lives in `getConnectionStatus` (devices `DevicesView`); import it instead of re-deriving it.
- Keep view components under ~300 lines; split into sections/subcomponents rather than growing a file. Components take a `dark` prop (the Super Admin console uses the dark theme). Icons are lucide SVGs only, with no emojis in source.

### Docker
`apps/api/Dockerfile` and `apps/web/Dockerfile` are multi-stage builds with the repo root as context. The web container is Nginx serving the SPA (`try_files` fallback to `index.html`) and reverse-proxying `/api/` to the `api` service (`apps/web/nginx.conf`). `db-init` runs `db:push`, `db:seed`, then `db:rls` once before the API starts.
