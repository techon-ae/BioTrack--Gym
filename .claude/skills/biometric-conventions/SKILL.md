---
name: biometric-conventions
description: Project rules for the Biometric monorepo (api, web, packages/db, shared, ui). Use when adding or changing API modules, database queries, DTOs, permissions, Radix/UI components, or web features, and when reviewing code for bugs, performance or maintainability.
---

# Biometric repo conventions

Follow the existing structure. Copy the closest existing module (for example `devices`) instead of inventing a new layout.

## 1. Tenant safety (most important)
- Every query on a tenant table SHOULD filter by `organization_id` (defense in depth). RLS now also enforces it: the API runs as the `app` role and `TenantContextInterceptor` scopes each request. After schema changes run `pnpm db:push` then `pnpm db:rls`.
- Branch Admins are limited to their own `branchId`. Follow `DevicesController.getScope()`.
- Look up ids (employee, device, branch) with BOTH the id and `organization_id`, never the id alone.

## 2. API (`apps/api/src/modules/<name>/`)
- Layout: controller, service, module, `dto/`. Register the module in `app.module.ts`.
- Controller: `@UseGuards(JwtAuthGuard)` plus a permission check (`canManageDevices`, `canManageWorkforce`, ...) or the `COMPANY_ADMIN` role. Keep controllers thin; business rules go in the service.
- Add `@ApiTags(...)` (register new tags in `main.ts`). Every DTO field needs a class-validator decorator (`forbidNonWhitelisted` is on).
- Import `eq, and, or, sql, desc, asc, inArray` from `@biometric/db`, not `drizzle-orm`.
- Return explicit shapes (see `toItem` in devices.service). Never return `password_hash`, `secret_hash` or whole rows.

## 3. Performance
- Fetch related data with one joined query (like `findRows` in devices.service), not a query per row (N+1).
- List endpoints must be bounded: add pagination/limit once a table can grow (punches, audit_logs, daily_attendances will).
- Select only the columns you need. Add an index for any new column used in a `where` or `orderBy` on a large table, in the schema file.
- Web: memoize table `columns` (`useMemo`) and handlers passed to them, as `DevicesView` does. Avoid refetching everything after each small change when the response already contains the updated item.

## 4. Find hidden bugs early
- Check-then-insert is a race. Uniqueness is enforced by the DB unique indexes; also catch Postgres error code `23505` and turn it into a `ConflictException`.
- Multi-step writes that must succeed together (create X plus its user/links) go in one `db.transaction`.
- Handle "not found / not yours" explicitly (`NotFoundException`) rather than assuming a row exists.
- Dates: store UTC (`timestamp with time zone`); convert with helpers in `@biometric/shared` `timezone.ts` for display.
- Prefer deactivating (`is_active = false`) over deleting rows other tables reference.
- When reviewing, ask: what if the list is empty, the id belongs to another company, the user is a Branch Admin, or the same request is sent twice?

## 5. Database / shared packages
- Schema in `packages/db/src/schema/*`; shared enums, types and permissions in `packages/shared`. Add things there once, never duplicate enums in api or web.
- API and web read `@biometric/db` / `@biometric/shared` from built `dist/`: rebuild after editing them.

## 6. Frontend (Radix UI first)
- UI primitives come from `@biometric/ui` (Dialog, DropdownMenu, Tabs, DataTable, Toaster, Button, Card, Badge, lucide icons). If a primitive is missing, add a Radix-based component to `packages/ui/src/components` and export it from `index.tsx`; never hand-build modals/dropdowns/tabs in a page.
- Components accept the `dark` prop pattern used in `@biometric/ui`. No emojis in source.
- Feature layout: `features/<feature>/{components,services,pages,context,hooks}`. HTTP only through `lib/api-client.ts` via a `*.service.ts`.
- `DashboardPage.tsx` is already very large. Do NOT add more state/handlers to it; put new logic in a feature hook (`features/<feature>/hooks`) and keep the page as wiring.

## 7. Maintainability
- Small functions, descriptive names, no copy-paste of large blocks; extract shared helpers into the module (or `packages/shared` if used by both api and web).
- No dead code, no commented-out code, no `any` unless unavoidable.
- Keep changes scoped to what was asked.

## 8. Industry-standard code and folder structure
- One responsibility per file. Business rules in services (api) or hooks (web); controllers and components stay thin.
- Where things go: API feature code in `apps/api/src/modules/<name>/`, cross-cutting code (guards, decorators) in `apps/api/src/common/`, web feature code in `apps/web/src/features/<feature>/`, shared UI in `packages/ui`, enums/types/permissions shared by api and web in `packages/shared`, tables in `packages/db/src/schema`.
- Naming (match what exists): api files `kebab-case.type.ts` (`create-device.dto.ts`); React components `PascalCase.tsx`; variables/functions `camelCase`; DB tables and columns `snake_case`; enums `UPPER_SNAKE`.
- Config and secrets come from env via `ConfigService`; never hard-code URLs, keys or passwords.
- Errors: throw Nest exceptions with clear messages; never swallow errors silently; no leftover `console.log`.
- Write parsing/calculation logic (for example punch payload parsing, attendance math) as pure functions so it can be tested without the database.
- Git: branches `feat/<topic>-<name>`, commits in Conventional Commits style (`feat(devices): ...`, `fix(db): ...`, `docs: ...`), small focused commits.

## 9. Work efficiently (low token use)
- Locate before reading: use Grep/Glob to find the spot, then read only that range. Big files such as `DashboardPage.tsx` (1800+ lines) should never be read whole.
- Do not read generated or bulky files unless the task needs them: `pnpm-lock.yaml`, `dist/`, `node_modules/`, `packages/db/drizzle/meta/*.json`, `.turbo/`.
- Reuse the closest existing module as the pattern instead of exploring the whole repo.
- Make small targeted edits; do not rewrite whole files. Do not re-read a file just after editing it.
- Do only what was asked: no unrequested refactors, extra features, or "just in case" handling.
- Do not start subagents for simple lookups.
- Stop long-running dev servers when finished.

## Before finishing
- Run `pnpm typecheck` (only automated check; also the pre-commit hook).

## Patterns added by the quality refactor
- Web: server data goes in TanStack Query hooks under `features/<f>/hooks`; pages only compose. Never add fake fallback data in `catch`.
- Lists that can grow (employees, punches) are server-paginated `{items,total,page,pageSize}`; pickers use a capped `/options` endpoint.
- API: protect controllers with `PermissionsGuard` + `@RequirePermission`; scope BRANCH_ADMIN with the branch-scope helpers.
- Run `pnpm lint` and `pnpm typecheck` before committing; avoid new `any`.
