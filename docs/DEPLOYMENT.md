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

Timmy terminals -> http://device.biotec.techon.ae (port 80, plain WebSocket)
        -> host nginx (file /etc/nginx/sites-available/device)
        -> api container, 127.0.0.1:7788 (the device WebSocket listener)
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
- `db-init` passes `APP_DB_PASSWORD`, `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD`; its command is `db:push`, `db:seed`, then `db:rls`. `db:seed` creates only the Super Admin, never a company. On a new database set both `SUPER_ADMIN_` values in `~/biometric/.env` before the first start (without them `db-init` fails with a message and the app does not start). Once a Super Admin exists the seed changes nothing, and the two values can be removed. Then sign in at `/super-admin/login` and use **Add company**. The demo company is created only by `db:seed:demo`: never run that on a server.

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
4. `~/biometric/.env` created on the VPS only (never in git): `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `DATABASE_URL`, `APP_DATABASE_URL` (these two use the random passwords and host `postgres`), `JWT_SECRET` (random 32 bytes), `WEB_URL=https://biotec.techon.ae`. A new database also needs `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` (see section 4).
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
- A server set up before 2026-11-27 may have the demo seed accounts (company `mphasis-demo`, password `admin123`: `admin`, `branchadmin`, `hradmin`, `manager`, `employee`, and the super admin `superadmin@mphasis.com`). They are public in the repo. Change or deactivate them in the app after the first start. The two demo employees (`EMP-001`, `MGR-001`) were removed from the production database by hand (users switched off, `employee_id` cleared, employees deleted).
- The host shows "System restart required" (Ubuntu updates). Restart only at a quiet time; all containers use `restart: always`.
- Every deploy restarts the `api` container. Timmy/AiFace terminals (firmware `ai806_fp06v_v5.22`) get no reply during the restart and stay Offline until someone restarts the terminal by hand. Before rebooting the host or deploying at a busy time, plan a terminal restart afterwards. Check reconnection with `cd ~/biometric && docker compose -f docker-compose.yml -f docker-compose.prod.yml logs --since 3h api`.
- A leftover debug capture of device traffic may still exist on the VPS: `/etc/nginx/conf.d/device-log.conf` (or a similar `device-log.conf`) and `device-body.log`. List with `sudo find /etc/nginx /var/log/nginx -name 'device-*'`; remove the files, then `sudo nginx -t && sudo systemctl reload nginx`. Look at what exists before deleting, and remove any `access_log`/`log_format` lines in `sites-available/device` that point to it.
- Terminal clock: NTP is off on the office AiFace (time zone 0, set by hand), so it can drift. Set NTP on with UAE time (+4) in the terminal's web page.
- Deploy tags are only `latest`, so there is no one-click image rollback; revert the commit instead (or change the workflow to also tag with the commit SHA).
- On the Windows developer machine, `pnpm` does not run; builds are done through Docker. Git may convert line endings (LF/CRLF); scripts that edit files should keep each file's own line endings.

- Turn on HTTP/2 for the site (`http2 on;` inside the HTTPS `server` block of `/etc/nginx/sites-available/biotec`, or `listen 443 ssl http2;` on nginx older than 1.25.1; then `sudo nginx -t && sudo systemctl reload nginx`). Without it a browser allows six connections to the site, shared by all tabs, and the live updates of several visible windows can use them all up.
- The API description at `/api/docs` is off in production. Set `API_DOCS=true` in `~/biometric/.env` only while you need it.

- The first deploy after 2026-11-28 changes how holidays are stored (each now lists who it is for). `db:push` moves the old ones by itself; take a backup first. Holidays that were on the Global rules now apply to everyone, including people with department, group or personal rules, and the last 62 days they touch are worked out again.

## 8. Not done / open items

- The deploy after 2026-11-28 adds columns and a `SHIFT_CHANGE` request type (company profile, request emails, shift change, two-step sign-in); `db:push` does it, take a backup first. With `SMTP_HOST` set, request emails start at once (each company can switch them off under Settings). Add `SECRETS_KEY` before people turn on two-step sign-in.
- The first deploy with leaver removal (2026-11-28) takes everyone whose employment already ended off the ZKTeco pull and Timmy terminals at the next sync, with their fingerprints and faces. The app has no copy, so check the end dates first.
- Alert emails need `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` in `~/biometric/.env`; without them alerts are logged as failed.
- ZKTeco machines: the VPS cannot reach machines on a private office network. ZKTeco pull (worker connects out to port 4370) needs a VPN or a forwarded port.
- Timmy terminals (see section 9): set up for clients, but the protocol has no secret or TLS, so add a per-device office IP allow-list for clients that need it.
- Automatic nightly backup (cron) and off-server copies.
- Image tags per commit for rollback.
- Moving the repo's GitHub Actions to Node 24-ready action versions (GitHub warns that the current ones run on Node 20).

## 9. Biometric terminals that connect in (Timmy, many clients)

Timmy terminals connect OUT to the server over a plain WebSocket, so a client needs no VPN or router change. The first attempt used port 7788 directly and failed because the VPS only accepts 80 and 443 (ports 22 and 8443 time out too), and `docker-compose.prod.yml` published nothing for the API. The chosen design reuses port 80 through the host nginx, like the site itself.

Pieces:
- `docker-compose.prod.yml`: the `api` service publishes `127.0.0.1:7788:7788` (host only, never public). This reaches the server through the normal deploy (push to `master`, CI, images, `up -d`); the server does not build or `git pull`.
- DNS: A record `device.biotec` for `techon.ae` -> the VPS IP (same as `biotec`).
- Host nginx, new file `/etc/nginx/sites-available/device`, linked into `sites-enabled` like `biotec`. Existing site files are not edited. No certbot and no redirect to https for this block (the terminal cannot follow a redirect or use TLS):

```nginx
server {
    listen 80;
    server_name device.biotec.techon.ae;
    location / {
        proxy_pass http://127.0.0.1:7788;
        # The terminal hangs up right after sending an answer to a command; without this nginx drops that answer (status 499).
        proxy_ignore_client_abort on;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_read_timeout 1d;
        proxy_send_timeout 1d;
        proxy_connect_timeout 3s;
        # While the API restarts (every deploy), answer in JSON instead of a 502 page: the AiFace
        # firmware stops talking after a 502 until it is restarted by hand. result:false means
        # nothing was saved, so the terminal keeps its punches and sends them again.
        proxy_intercept_errors on;
        error_page 502 503 504 = @timmy_wait;
    }

    location @timmy_wait {
        default_type application/json;
        return 200 '{"result":false,"reason":1}';
    }
}
```

ZKTeco terminals in push (ADMS) mode use the same host. Add this block inside the same `server { ... }`, above `location /`, so `/iclock/` reaches the API (port 4000 is published to the host only, in `docker-compose.prod.yml`):

```nginx
    location /iclock/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        client_max_body_size 5m;
    }
```

On the ZKTeco terminal (Cloud Server Setting): Server Mode ADMS, Enable Domain Name on, Server Address `device.biotec.techon.ae`, proxy off, HTTPS off (there is no port field; it uses 80). Register the device in the app with its serial number exactly as printed. A terminal is in one server mode at a time: do not switch a Timmy/AiFace terminal to ADMS, it already syncs through the WebSocket. Check: `curl -i "http://device.biotec.techon.ae/iclock/cdata?SN=<serial>"` answers `GET OPTION FROM:` for a registered serial, 404 for an unknown one.

One-time server steps (after the deploy that publishes the port): `sudo ln -s /etc/nginx/sites-available/device /etc/nginx/sites-enabled/device && sudo nginx -t && sudo systemctl reload nginx`.

Test (should answer `101 Switching Protocols`):
`curl -i -m 5 -H "Connection: Upgrade" -H "Upgrade: websocket" -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" http://device.biotec.techon.ae/`

For each client: register the terminal in the app (serial number exactly as printed, type Timmy, "Device sends punches to server"), then on the terminal set Server Req = Yes, Use domainNm = Yes, DomainNm = `device.biotec.techon.ae`, SerPortNo = `80`. Tenancy is by the unique serial number. The listener refuses unknown serials, drops connections that do not say who they are within 20 s, and bans an address after 10 refused attempts (details in `docs/device-integration.md`, section 9).

## AI assistant (optional)

Add `GEMINI_API_KEY=...` to the server `.env` and recreate the `api` container. Create the key in Google AI Studio in a project with billing switched on: Google's terms (aistudio.google.com/docs/terms) say that on the unpaid plan submitted content may be used to improve its products and read by reviewers, and that personal data must not be sent there. The Super Admin then switches the assistant on for each company that should have it (Companies > Add or Edit company). `GEMINI_MODEL` and `ASSISTANT_DAILY_LIMIT` are optional.

## Email, password reset and scheduled reports

Add these to the server `.env`, then recreate the `api` container.

```
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM="BioTrack <no-reply@example.com>"
APP_URL=https://biotec.techon.ae
SECRETS_KEY=<a long random text, kept with your other secrets>
```

- Without `SMTP_HOST` and `SMTP_FROM`, alerts and email reports fail, and "Forgot password" asks people to contact their administrator.
- `APP_URL` is where password reset links point.
- `SECRETS_KEY` encrypts saved FTP and SFTP passwords. If it changes, those passwords must be typed again.
- Keep `REPORT_DELIVERY_ALLOW_PRIVATE` unset on a shared server. Set it to `true` only when the FTP or SFTP server is on your own private network.
