# What is left to do

Updated 16 December 2026, for BioTrack Gym (the gym version of BioTrack).

- Part 1: steps to do before and after going live.
- Part 2: tests that need real equipment or accounts.
- Part 3: features not built yet.
- Part 4: known limits.

The full server guide is [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). How the screens and rules work is in `CLAUDE.md`.

## Part 1. Going live

### Before you deploy

- [ ] **Back up the server database.** Every deploy can change the database structure (the latest migrations are 0008 WhatsApp message switches and 0009 `device_users.access_blocked`).

  ```bash
  docker exec biometric-postgres pg_dump -U postgres biometric | gzip > ~/backup-$(date +%F).sql.gz
  ```

- [ ] **Add the settings** to the server `.env`.

  ```
  SMTP_HOST=
  SMTP_PORT=587
  SMTP_USER=
  SMTP_PASS=
  SMTP_FROM="BioTrack Gym <no-reply@yourdomain>"
  APP_URL=https://your-domain
  SECRETS_KEY=
  ```

  - Get the `SMTP_` values from your email provider.
  - Make `SECRETS_KEY` with `openssl rand -hex 32` and keep a copy. If it changes, saved WhatsApp keys and FTP or SFTP passwords must be typed again.
  - The **worker** (WhatsApp reminders) needs the same `SECRETS_KEY` and `JWT_SECRET` as the API, or it cannot open the saved WhatsApp key.
  - Optional: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` to keep product pictures in Cloudinary instead of the database.

- [ ] **Allow file uploads in the server nginx.** Add `client_max_body_size 6m;` inside the `server` block, then run:

  ```bash
  sudo nginx -t && sudo systemctl reload nginx
  ```

- [ ] **Run the worker** (`apps/worker`, compose service `worker`). Without it no WhatsApp message is sent and PULL terminals are not read.

### After the deploy

- [ ] Watch the **Actions** tab until CI and the deploy are green. If the deploy asks to **truncate** a table, answer **No** and check the log.
- [ ] **Change every demo password** that is still `admin123` (it is written in the project files). Your own: sidebar user menu, **Change password**. Others: **Settings > Accounts**, **Reset password**. Switch off accounts you do not use.
- [ ] **Change the Super Admin password** at `/super-admin/login`, user menu, **Change password**.
- [ ] **Do not run the demo seeds** on the live database (`db:seed:demo`, `demo:seed`).
- [ ] **Test email:** use "Forgot password" on the sign-in page (the account needs an email address).
- [ ] **Test a scheduled report:** Reports > Scheduled reports > New schedule, then **Send now**.
- [ ] **Set a nightly database backup** (cron) and keep a copy away from the server.

### On your own computer

- [ ] After pulling main, run `pnpm db:push` then `pnpm db:rls` to apply new migrations.
- [ ] Old test data from manual testing may remain in a local database. `pnpm db:seed:demo` gives a clean demo company again.

## Part 2. Tests that need real equipment or accounts

None of these have been tried on real hardware or real services. Everything below was checked only against the simulator (`pnpm device:simulate`) or a local stand-in.

- [ ] **ZKTeco push (ADMS):** punches arrive (verify codes 1 and 15 mean fingerprint and face), and the status turns offline about 30 seconds after the machine is switched off.
- [ ] **ZKTeco push, members:** members and photos reach the machine.
- [ ] **ZKTeco push, door access:** with "door access follows plan" on, a frozen, cancelled or unpaid member is removed from the terminal and put back when they may enter again. This erases their fingerprints on that terminal, so check how that feels in practice.
- [ ] **ZKTeco pull (port 4370):** punches are downloaded, members are written, and "door access follows plan" switches people off and on while their fingerprints stay.
- [ ] **Door commands:** unlock, reboot and clear from "Control device" on a real terminal. Push terminals refuse reboot, unlock and clear until their command text is confirmed.
- [ ] **Doors and access hours:** the hour slots reach the terminal and a member outside their hours is refused.
- [ ] **Timmy:** punches, member sync, online and offline status.
- [ ] **Delete a device and add it again** with the same serial number (the punches must come back under it).
- [ ] **End a test member's employment** with a past date: they must disappear from ZKTeco pull and Timmy terminals, and their punches must stay.
- [ ] **User ID with letters:** first switch on the alphanumeric User ID setting on the ZKTeco terminal. The app does not switch it on.
- [ ] **WhatsApp gateway:** send a real reminder through your provider. The message format (`{to, message}` with a Bearer key) is our own choice and may need adjusting.
- [ ] **Cloudinary:** upload a product picture with real credentials.
- [ ] **Docker:** `pnpm docker:up` has not been run on a machine with Docker.
- [ ] **Arabic:** have a native speaker read the screens and check right-to-left layout.

## Part 3. Features not built yet

- [ ] **General and Devices tabs of System settings:** they only save in the browser (company name, TRN, tax rate, decimals, open-door button, daily restart). Add server routes, then delete `settings.local.ts`.
- [ ] **Left out for lack of API:** SMTP and test email screen, "confirm before adding", QR card number, email verification, notification toggles, a test WhatsApp message.
- [ ] **Push terminals:** open door, reboot and clear (command text not confirmed), and switching a person off without deleting them (the `userauthorize` table was not confirmed).
- [ ] **Anti-passback:** it is stored on doors but not sent to terminals (the option key is not documented).
- [ ] **Copy fingerprint and face templates**, cards and device passwords between machines.
- [ ] **Compare the user list** on a machine with the app.
- [ ] **Put a member on chosen devices only** (today it follows the branch).
- [ ] **Pay a supplier** (payables currently equal all posted purchases unless a payment is recorded).
- [ ] **Giving money back:** cancelling a membership can void its payments, but the app does not record the refund itself. Staff hand the money back.
- [ ] **Custom member fields, certificates and documents.**
- [ ] **Database backup from the app.**
- [ ] **More roles** (Trainer, Monitor, Customer): the `role` database enum has to change first.
- [ ] **Per-report permissions:** the `report_*` keys exist but the single `reports` right gates every report.
- [ ] **Sign in with company directory accounts (LDAP).**

A mobile app is not planned.

## Part 4. Known limits

### Security

- ZKTeco push and Timmy machines are identified by serial number only (no secret). Where a client needs it, allow only their office IP address.
- The Timmy connection has no encryption. Keep port 7788 off the internet or behind a proxy with TLS.
- On the server, check that the database logins (`app`, `super_admin`, `purge`) do not still use default passwords from the code.

### Operation

- A member with no plan at all counts as "no right to enter", so with the door rule on, a push terminal removes them. Sell the plan before enrolling a fingerprint on a push terminal.
- Cancelling a membership does not change its invoice number or history; only its payments can be voided with it.
- Deleting a member who has memberships or payments is refused (409). Use **End employment**: history is kept.
- Live page updates assume one API server. With more than one, some updates can arrive up to a minute late.
- Only the shared logic (`packages/shared`) has automated tests. The API and the web screens have none.
- A deploy restarts the API. Some Timmy terminals then need a manual restart.
- Deploys keep only the newest images, so going back means reverting the commit.
- Broadcast messages: the server part exists with no screens (it is also the push command queue).
