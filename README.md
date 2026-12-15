# BioTrack Gym

A multi-gym admin portal. Each gym (company) manages its members, memberships, payments, shop sales, stock, doors and biometric terminals, and sees its own reports. One gym can never see another gym's data.

Monorepo with **pnpm** and **Turborepo** (Node 22): NestJS 11 API, React 19 + Vite 6 + Tailwind 4 web app, PostgreSQL 16 through Drizzle ORM, and a background worker.

For the detailed rules and every module, read [CLAUDE.md](CLAUDE.md). The server guide is [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## What is inside

| Area | What it does |
| :--- | :--- |
| Members | Register (with a first membership), edit, Excel import, photos, device PIN, side view |
| Memberships | Sell, renew, stop and activate (freeze), cancel, expiry tabs, A4 and 80 mm invoices |
| Payments | Payments per membership (never more than owed), totals per method, PDF and Excel |
| Shop | Point of sale, sales invoices, products, suppliers, purchase and opening-stock invoices, stock on hand |
| Access control | Areas, doors, access hours, door open, plan-based door access, device commands |
| Check-ins | Person Log, Live Monitor with a verdict for each visitor, manual entrance, visit counting |
| Reports | 14 reports (punches, accounts, memberships and clients, products), CSV, Excel and PDF, scheduled delivery |
| Dashboard | Gym figures: sales, receivables, active and expiring memberships, low stock, check-ins |
| Settings | Roles and data access, company profile, **System settings** (member rules), **WhatsApp** (reminders, daily report, message texts), English and Arabic |
| Super Admin | Companies (limits, expiry, suspend), devices, activity log |

Biometric terminals: ZKTeco (push over ADMS, or pulled by the worker over TCP 4370) and Timmy (web request or WebSocket), plus a generic JSON push (`POST /api/device/punches`).

## Quick start (local)

Needs Node 22 and pnpm. For the database use Docker, or an existing PostgreSQL.

```bash
pnpm install
pnpm start:fresh     # env files, Postgres container, schema, demo data, then the dev servers
```

`pnpm start:fresh` expects Docker for the database. Without Docker, create an empty PostgreSQL database, set `DATABASE_URL` and `APP_DATABASE_URL` in `apps/api/.env` (use `127.0.0.1`, not `localhost`), then run:

```bash
pnpm db:push && pnpm db:rls && pnpm build && pnpm db:seed:demo && pnpm dev
```

Open the web app at http://localhost:3000. The API is on port 4000 and its description is at `/api/docs` while developing.

### Demo logins

Every password is `admin123`; the company is `mphasis-demo`.

| Role | Email | Sees |
| :--- | :--- | :--- |
| Super Admin | `superadmin@mphasis.com` | the console at `/super-admin` |
| Company Admin | `admin@mphasis.com` | everything, including settings and roles |
| Branch Admin | `branchadmin@mphasis.com` | one branch: memberships, payments, devices, doors |
| HR Admin | `hradmin@mphasis.com` | members and memberships |
| Manager | `manager@mphasis.com` | read access to memberships and payments |
| Member | `employee@mphasis.com` | the member's own dashboard and punches only |

The demo data has plans, three memberships (one renewed, one stopped and reactivated), payments, doors and access hours, products with stock, and sales and purchase invoices. The two demo members have mobile numbers, so WhatsApp reminders can be tried at once.

## Daily commands

```bash
pnpm dev                 # build, then API (4000) and web (3000)
pnpm dev:worker          # the worker: pulls PULL devices and sends WhatsApp messages
pnpm typecheck           # the gate used by the pre-commit hook and CI
pnpm lint
pnpm build
pnpm --filter @biometric/shared test     # unit tests of the shared rules
pnpm db:push && pnpm db:rls              # apply schema changes, then restore row-level security
pnpm device:simulate --sn <SERIAL>       # pretend to be a ZKTeco push terminal
pnpm demo:seed                           # more demo data through the running API
```

`@biometric/db`, `@biometric/shared` and `@biometric/punch-core` are used from their built `dist/` folders. After changing one, run `pnpm build` (or `pnpm --filter <package> build`).

## Packages

| Path | Role |
| :--- | :--- |
| `apps/api` | NestJS REST API (prefix `/api`, port 4000) and the terminal listener (`/iclock/*`, port 7788 for Timmy) |
| `apps/web` | The web app, one folder per feature under `src/features` |
| `apps/worker` | No HTTP. Pulls punches from PULL devices and sends the WhatsApp reminders and daily report |
| `packages/db` | Drizzle schema, migrations, row-level security, seed scripts |
| `packages/shared` | Types, permissions, and the pure rules (memberships, money, visits, access, reports) with their tests |
| `packages/punch-core` | Shared punch storage and the device drivers |
| `packages/ui` | Shared components (Radix and Tailwind). Pages import from here instead of hand-writing modals and forms |

## Deploy with Docker

```bash
docker compose up --build -d     # postgres, db-init, api, worker, web (nginx on port 3000)
```

`db-init` applies the schema, creates the first Super Admin (`SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD`, no demo company), and applies row-level security before the API starts. `docker-compose.prod.yml` is the server override (published images, limits, localhost-only ports behind a proxy).

Set these in the environment (see `apps/api/.env.example` and `apps/worker/.env.example`):

- `JWT_SECRET` and `SECRETS_KEY`: long random values. **The API and the worker need the same values**, or the worker cannot open the saved WhatsApp key.
- `APP_URL` and the `SMTP_*` values: password reset and emailed reports.
- `CLOUDINARY_*` (all three, optional): product pictures in Cloudinary instead of the database.
- `WHATSAPP_ALLOW_PRIVATE=true` only if the WhatsApp gateway is on your own network.
- Keep `API_DOCS=false` on a server. Keep port 7788 off the internet, or put it behind a proxy with TLS.

Back up the database before every deploy, because each one can change the structure (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).

## WhatsApp

Open Settings > WhatsApp as a Company Admin. Enter the gateway address and key, the reminder days (for example 7 and 3) and time, the manager's number for the daily report, and the message texts. A text can use `~FullName~`, `~SubscriptionName~`, `~EndDate~` and `~Balance~`.

The worker sends, once a day per company at its own local time: a reminder before a membership ends, a balance reminder (with the first reminder, only when something is owed), a message the day after a membership ended without renewal, and the manager's report. It skips members with a newer membership, a stopped or cancelled one, no mobile number, or WhatsApp switched off, and never sends the same message twice.

The gateway format is our own: a JSON `POST {to, message}` to the address, with `Authorization: Bearer <key>`; any 2xx answer counts as sent. It has been tested with a local stand-in, not with a real WhatsApp provider.

## What has and has not been tested

Checked with the running system: every API route and report, every web page, the settings screens against the real API, device punches (generic JSON and ZKTeco ADMS upload, with duplicates, unknown PINs, impossible times and wrong secrets), device commands, the Live Monitor, and the WhatsApp worker against a local gateway.

**Not yet tried on real equipment:** ZKTeco and Timmy terminals (wire formats come from public notes and one terminal model), door open on a real controller, a real WhatsApp provider, a real Cloudinary upload, and the Docker build. The details and limits are in [CLAUDE.md](CLAUDE.md) and [docs/device-integration.md](docs/device-integration.md).
