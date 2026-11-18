# Deployment guide (production VPS + GitHub CI/CD)

This file records how the project was put on a shared VPS and how it is updated. It is written so a person or another AI assistant can pick up the work without the original chat. No secrets are stored here.

## 1. Summary

- Live address: `https://biotec.techon.ae`
- Server: one Ubuntu 24.04 VPS (7.8 GB RAM, 90 GB disk, user `ubuntu`) that **already hosted other projects** (a Next.js app on port 3000 and a PHP site, both behind the host's nginx; MySQL on 127.0.0.1:3306). Nothing of those projects may be changed, slowed down or deleted.
- This project runs in Docker next to them, on a private local port (`127.0.0.1:8085`). The host's nginx forwards one domain to it.
- Updates are automatic: a push to `master` runs CI, builds three Docker images on GitHub, pushes them to GitHub Container Registry (`ghcr.io`) and restarts the stack on the VPS. The VPS never builds anything and has no copy of the source code.
- GitHub account/owner: `techon-ae` (a personal account, repo `techon-ae/Biometric`).

## 2. How the pieces connect

```
Browser -> https://biotec.techon.ae
        -> host nginx on the VPS (ports 80/443, TLS by certbot; file /etc/nginx/sites-available/biotec)
        -> web container (nginx, published only on 127.0.0.1:8085)
              /        -> React build (static files)
              /api/    -> api container (NestJS, port 4000, not published)
                            -> postgres container (5432, not published)
        worker container -> postgres (pulls punches from ZKTeco/Timmy devices)
```

- The single-domain, single-port behaviour comes from `apps/web/nginx.conf` (rules `location /` and `location /api/`), copied into the image by `apps/web/Dockerfile`. It is not related to Turborepo; Turborepo only runs `pnpm build` while the images are built.
- Containers talk over the Docker network by service name (`api`, `postgres`). Only the web container has a published port.
- Data lives in the Docker volume `postgres_data`. A deploy replaces containers but keeps the volume.

## 3. Files added or changed for hosting

| File | Purpose |
| :--- | :--- |
| `.github/workflows/deploy.yml` | Deploy pipeline (see section 5). |
| `docker-compose.prod.yml` | Production overrides on top of `docker-compose.yml` (see section 4). |
| `docker-compose.yml` | Removed the public `4370` mappings (nothing listens there; the server connects out to ZKTeco devices on 4370). |
| `apps/api/package.json`, `pnpm-lock.yaml` | Added `pdfkit` and `@types/pdfkit` (PDF export of reports). The lockfile was updated inside a Docker container because `pnpm` did not run on the developer's Windows machine. |
| `apps/api/src/modules/reports/report-pdf.ts` and the reports controller | PDF export (`?format=pdf`). Not hosting related, but it needed the new dependency. |
| three small lint fixes (`time-format.ts`, `data-table.tsx`, `zkteco/realtime.ts`) | CI (`pnpm lint`) was failing; deploys only run after CI passes. |

### `docker-compose.prod.yml` in detail
- `postgres` and `api`: `ports: !reset []` (no public ports; needs Compose v2.24+).
- `web`: `ports: !override ["127.0.0.1:8085:80"]`, the only door into the stack.
- `db-init`, `api`, `worker`, `web`: `image:` set to `ghcr.io/techon-ae/biometric-{api,worker,web}:latest`, so `docker compose pull` + `up --no-build` is enough on the server. `db-init` uses the api image.
- Resource caps so the other apps on the VPS are not starved: `mem_limit`, `cpus`, `cpu_shares: 128` (low priority), `oom_score_adj: 500` (Linux stops our containers first when memory runs out).
- `api.environment.TRUST_PROXY: "2"` (two proxies in front: host nginx and the web container's nginx).
- `db-init` passes `APP_DB_PASSWORD` and its command is `db:push` then `db:rls`, **without `db:seed`**. The seed re-creates the demo employees and logins, so anything deleted on the server would come back on the next deploy. On a brand new server run the seed once by hand: `docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm db-init sh -c "pnpm --filter @biometric/db db:seed"`.

## 4. Deploy pipeline (`.github/workflows/deploy.yml`)

Trigger: `workflow_run` of "Continuous Integration (CI)" finishing successfully on `master`, or manual "Run workflow". The file must exist on `master` or GitHub ignores it.

1. Job `images`: build and push `biometric-api`, `biometric-worker`, `biometric-web` (`:latest`) to `ghcr.io/techon-ae/`, using the built-in `GITHUB_TOKEN` and a GitHub Actions cache.
2. Job `deploy`: copy `docker-compose.yml` and `docker-compose.prod.yml` to `/home/ubuntu/biometric` (scp), then over SSH run `docker compose pull`, `up -d --no-build --remove-orphans`, `docker image prune -f` and a `curl` health check on `127.0.0.1:8085`.

CI itself (`.github/workflows/ci.yml`): `pnpm typecheck`, `pnpm lint`, `pnpm build` on Node 22. A red CI run blocks the deploy.

### GitHub secrets (repo Settings > Secrets and variables > Actions)
`VPS_HOST` (VPS IP), `VPS_USER` (`ubuntu`), `VPS_SSH_KEY` (private half of a dedicated ed25519 deploy key; the public half is in `~/.ssh/authorized_keys` on the VPS and the private file was deleted from the VPS after copying).

## 5. One-time VPS setup that was done

1. `sudo cp -r /etc/nginx ~/nginx-backup` (backup of the existing web server config).
2. 2 GB swap file (`/swapfile`, in `/etc/fstab`), because the VPS had none and a memory spike would have killed the other apps.
3. Docker installed with `curl -fsSL https://get.docker.com | sudo sh`; `ubuntu` added to the `docker` group.
4. `~/biometric/.env` created on the VPS only (never in git): `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `DATABASE_URL`, `APP_DATABASE_URL` (these two use the random passwords and host `postgres`), `JWT_SECRET` (random 32 bytes), `WEB_URL=https://biotec.techon.ae`.
5. `docker login ghcr.io -u techon-ae` with a classic personal access token that has only `read:packages` (images are private).
6. DNS: A record `biotec` for `techon.ae` pointing to the VPS IP (set at the domain registrar).
7. Host nginx: new file `/etc/nginx/sites-available/biotec`, symlinked into `sites-enabled`, proxying `biotec.techon.ae` to `http://127.0.0.1:8085` (with `X-Forwarded-*` headers and `proxy_buffering off` so the live attendance Server-Sent Events work). Existing site configs were not edited. HTTPS from `sudo certbot --nginx -d biotec.techon.ae` (auto-renewing).

## 6. Everyday operations

| Task | How |
| :--- | :--- |
| Ship a change | Merge to `master`; watch the Actions tab. Fix forward or `git revert` to undo. |
| Look at the stack | `docker ps`, `docker logs biometric-api --tail 100` (names: `biometric-web`, `biometric-api`, `biometric-postgres`, `biometric-worker-1`). |
| Change a secret/setting | Edit `~/biometric/.env`, then `cd ~/biometric && docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`. |
| Stop only this project | `cd ~/biometric && docker compose -f docker-compose.yml -f docker-compose.prod.yml stop`. The other apps are unaffected. |
| Backup | `docker exec biometric-postgres pg_dump -U postgres biometric \| gzip > ~/backup-$(date +%F).sql.gz` (recommended nightly via cron; keep copies off the server). |
| Run SQL | `docker exec -it biometric-postgres psql -U postgres -d biometric`. For a piped script use `docker exec -i` (without `-i` the input is silently ignored). |

## 7. Pitfalls and rules

- Never run `docker system prune`, `docker volume prune` or `docker compose down -v` on the VPS: they can delete `postgres_data` (the database).
- Never expose Postgres (5432) or the API (4000) publicly; only `127.0.0.1:8085` is published.
- The deploy runs `db:push` each time. A schema change that drops a column or table can lose data; take a backup first.
- The demo seed accounts (corporate ID `mphasis-demo`, password `admin123`: `admin`, `branchadmin`, `hradmin`, `manager`, `employee`, and the super admin `superadmin@mphasis.com`) are public in the repo. Change or deactivate them in the app after the first start. The two demo employees (`EMP-001`, `MGR-001`) were removed from the production database by hand (users switched off, `employee_id` cleared, employees deleted).
- The host shows "System restart required" (Ubuntu updates). Restart only at a quiet time; all containers use `restart: always`.
- Deploy tags are only `latest`, so there is no one-click image rollback; revert the commit instead (or change the workflow to also tag with the commit SHA).
- On the Windows developer machine, `pnpm` does not run; builds are done through Docker. Git may convert line endings (LF/CRLF); scripts that edit files should keep each file's own line endings.

## 8. Not done / open items

- Alert emails need `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` in `~/biometric/.env`; without them alerts are logged as failed.
- Biometric machines: the VPS cannot reach machines on a private office network. ZKTeco pull (worker connects out to port 4370) needs a VPN or a forwarded port. Timmy terminals that connect in need port 7788 published (it is closed in production now) and restricted to the terminals' IPs because that protocol has no secret or TLS.
- Automatic nightly backup (cron) and off-server copies.
- Image tags per commit for rollback.
- Moving the repo's GitHub Actions to Node 24-ready action versions (GitHub warns that the current ones run on Node 20).
