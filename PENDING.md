# What is left to do

Updated 27 November 2026.

- Part 1: steps you must do.
- Part 2: features not built yet.
- Part 3: known limits.

## Part 1. Your to-do list

Do these in order. The full server guide is [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

### Before you push

- [ ] **Back up the server database.** Every deploy changes the database structure.

  ```bash
  docker exec biometric-postgres pg_dump -U postgres biometric | gzip > ~/backup-$(date +%F).sql.gz
  ```

- [ ] **Add the email settings** to `~/biometric/.env` on the server.

  ```
  SMTP_HOST=
  SMTP_PORT=587
  SMTP_USER=
  SMTP_PASS=
  SMTP_FROM="BioTrack <no-reply@yourdomain>"
  APP_URL=https://biotec.techon.ae
  SECRETS_KEY=
  ```

  - Get the `SMTP_` values from your email provider.
  - Make `SECRETS_KEY` with `openssl rand -hex 32`. Keep a copy. If it changes, saved FTP and SFTP passwords must be typed again.

- [ ] **Allow file uploads in the server nginx.** Add `client_max_body_size 6m;` inside the `server` block of `/etc/nginx/sites-available/biotec`, then run:

  ```bash
  sudo nginx -t && sudo systemctl reload nginx
  ```

### Push

- [ ] Stage all changes, commit and push to `master`. GitHub then deploys by itself.

  ```bash
  git add -A
  git status
  git commit -m "feat: passwords, employee import and scheduled reports"
  git push
  ```

  Check the `git status` list before you commit.

- [ ] Watch the **Actions** tab until the CI and deploy runs are green.
- [ ] If the deploy asks to **truncate** a table, answer **No** and check the log.
- [ ] After the deploy, restart any Timmy terminal that stays offline.

### After the deploy

- [ ] **Change every demo password** that is still `admin123`. This password is written in the project files, so anyone who sees the code knows it.
  - Your own: initials at the bottom of the sidebar, then **Change password**.
  - Other accounts: **Settings > Accounts**, then **...** and **Reset password**. Switch off accounts you do not use.
- [ ] **Change the Super Admin password.** The app has no screen for this yet. Run on the server:

  ```bash
  read -s -p "New super admin password: " NEWPW; echo
  HASH=$(docker exec -e P="$NEWPW" -w /app/apps/api biometric-api node -e "console.log(require('bcryptjs').hashSync(process.env.P,10))")
  echo "UPDATE super_admins SET password_hash = :'h' WHERE email = 'superadmin@mphasis.com';" | docker exec -i biometric-postgres psql -U postgres -d biometric -v h="$HASH"
  unset NEWPW HASH
  ```

  The answer must be `UPDATE 1`. Use a long password.

- [ ] **Test email.** Use "Forgot password" on the sign-in page. The account needs an email address.
- [ ] **Test a scheduled report.** Reports > Scheduled reports > New schedule, then **...** and **Send now**.
- [ ] **Set a nightly backup** (cron) and keep a copy away from the server.

### Test with real machines

These were not tried on real hardware, or were changed after the last test.

- [ ] ZKTeco push (ADMS): punches arrive, and the status turns offline about 30 seconds after you switch the machine off.
- [ ] ZKTeco: employees and photos reach the machine.
- [ ] ZKTeco pull (port 4370): punches are downloaded.
- [ ] Timmy: punches, employee sync, online and offline status.
- [ ] Delete a device, then add it again with the same serial number.
- [ ] End a test employee's employment with a past date: they must disappear from the ZKTeco pull and Timmy terminals, and their punches must stay in the app.
- [ ] User ID with letters: first switch on the alphanumeric User ID setting on the ZKTeco terminal. The app does not switch it on.

## Part 2. Features not built yet

### Basic

- [ ] Super Admin password change screen.
- [ ] Database backup from the app.
- [ ] Custom employee fields, certificates and documents.

### Attendance

- [ ] Shift change request with approval.
- [ ] A screen for a temporary shift (one day or a short period).
- [ ] Time off instead of overtime.
- [ ] Approval flows with more than two steps.
- [ ] Leave groups (different allowances for different people).
- [ ] Custom pay codes.
- [ ] Work codes (a code picked on the terminal when punching).
- [ ] Custom report templates.
- [ ] Reports: break times, punches against schedule, all exceptions in one list.

### Devices and people

- [ ] Put an employee on chosen devices only (today it follows the branch).
- [ ] Automatic import of data from files.
- [ ] Sign in with company directory accounts (LDAP).
- [ ] Copy fingerprint and face templates, cards and device passwords between machines.
- [ ] Compare the user list on a machine with the app.

### Large modules (build only if a customer asks)

- [ ] Payroll: salaries, loans, advances, tax, payslips.
- [ ] Visitor management.
- [ ] Meeting rooms and meeting attendance.
- [ ] Door access control.
- [ ] Temperature screening.
- [ ] WhatsApp and SMS messages.
- [ ] More languages.
- [ ] AI assistant and attendance insights.

A mobile app is not planned.

## Part 3. Known limits

### Security

- Timmy and ZKTeco push machines are identified by serial number only. Where a client needs it, allow only their office IP address.
- The Timmy connection has no encryption.
- On the server, the `super_admin` and `purge` database logins still use the default passwords in the code. The database is not open to the internet, but this should be fixed in the code.

### Half finished

- Web clock-in: the server part exists, but its screens were removed, so it is off.
- Broadcast messages: the server part exists, with no screens.
- Leave balances are shown but not enforced.

### Operation

- Live page updates assume one API server. With more than one, some updates arrive up to a minute late.
- Only the shared logic has automated tests. The API and the web screens have none.
- A deploy restarts the API. Some Timmy terminals then need a manual restart.
- Deploys keep only the newest images, so going back means reverting the commit.
