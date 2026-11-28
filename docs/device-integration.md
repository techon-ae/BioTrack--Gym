# Device integration and recent work: full hand-over notes

Written for another AI model (or developer) who must understand this system without having seen the conversation that built it. It explains how the two biometric devices are connected, how people and punches move between the devices and the app, how adding an employee works in each direction, and the other changes made in the same working session. Read `CLAUDE.md` first for the general architecture; this file covers what was added or changed on top of it.

Dates are in the session's own calendar (2026-11-16 was the main working day). Everything below was verified against the code in this repository unless it is listed under "Not verified".

---

## 1. The two devices

| | ZKTeco terminal | Timmy "AI Biometric" terminal |
|---|---|---|
| Serial number | `CJPN214060112` | `AYSF22076074` |
| LAN address | `192.168.1.135`, TCP port `4370` | `192.168.1.24`, HTTP port `80` (web page), WebSocket client |
| Registered in the app as | device "New Dev", `connection_mode = PULL`, `protocol = ZKTECO_PULL` | device "Timmy (AI Biometric) Office", `connection_mode = PUSH`, `protocol = TIMMY_WS` |
| Who connects to whom | The server connects OUT to the terminal (pull + a live socket) | The terminal connects OUT to the server's WebSocket listener (port `7788`) |
| Recognition | face, fingerprint, password | mostly face; some fingerprint |
| Wire protocol | ZKTeco binary protocol over TCP 4370, through `node-zklib` 1.3.0 plus our own decoders | Vendor "websocket+json" protocol (JSON messages in WebSocket text frames) and a separate JSON HTTP API on the device |

The server machine that runs Docker had the LAN address `192.168.1.129` (same subnet as both devices). The PC has a second address `172.31.0.1` that belongs to Docker's network; devices must be pointed at `192.168.1.129`.

The `devices.protocol` column decides which code handles a device:

| `protocol` | Meaning | Code |
|---|---|---|
| `GENERIC_JSON` | A device that POSTs JSON punches to `POST /api/device/punches` with a serial and secret | `apps/api/src/modules/punches/punch-ingest.service.ts` |
| `ZKTECO_PULL` | Server reads a ZKTeco terminal over TCP 4370 | `packages/punch-core/src/zkteco/*`, `apps/worker`, `apps/api/src/modules/device-sync/*` |
| `ZKTECO_ADMS` | ZKTeco push protocol (device messages and machine user list only; not used for punches) | `apps/api/src/modules/device-push`, `device-users` |
| `TIMMY_HTTP` | Server reads a Timmy terminal through its HTTP `/api` (pull) | `packages/punch-core/src/timmy/*`, `apps/worker` |
| `TIMMY_WS` | A Timmy terminal connects to our WebSocket listener | `apps/api/src/modules/device-sync/timmy-ws.service.ts`, `mini-ws.ts` |

How a device record gets its protocol: `apps/api/src/modules/devices/devices.service.ts` has `protocolFor(mode, brand)`. Brand `TIMMY` with mode `PUSH` gives `TIMMY_WS`; brand `TIMMY` with mode `PULL` gives `TIMMY_HTTP`; brand `ZKTECO` (default) with `PULL` gives `ZKTECO_PULL`; `PUSH` without a brand gives `GENERIC_JSON`. The create/update DTO (`dto/create-device.dto.ts`) accepts `brand` (`ZKTECO` | `TIMMY`) and `devicePassword`. The Devices page form (`apps/web/src/features/devices/components/DeviceFormModal.tsx`) has a "Device type" dropdown and, for Timmy in pull mode, a "Device web password" box.

---

## 2. ZKTeco terminal (192.168.1.135): pull, live link, two-way people sync

### 2.1 What runs where

- **Pull worker** (`apps/worker`, compose service `worker`): every `PULL_INTERVAL_SECONDS` (default 60) it claims due PULL devices of every company (`FOR UPDATE SKIP LOCKED` plus `devices.pull_lease_until`), calls the driver for the device's `protocol`, and passes punches to `storePunches(..., "DEVICE_PULL")`. A failure is written to `devices.last_sync_error` and the device backs off 5 minutes.
- **Live punches** (`apps/api/src/modules/device-sync/device-realtime.service.ts`): the API keeps one TCP connection open to every `ZKTECO_PULL` device and receives each punch the instant it happens (ZK realtime event `REG_EVENT` 500). Punches are saved with the same `storePunches`. The periodic pull stays on as a safety net; the same punch arriving twice is stored once (unique on device, PIN and time).
- **People sync** (`apps/api/src/modules/device-sync/device-sync.service.ts`): a timer (`DEVICE_USER_SYNC_SECONDS`, default 60, `0` turns it off) plus an immediate run (after a 2 s delay) whenever an employee is created or changed.
- **People who have left:** on every sync, a User ID whose holders have all finished their last working day (`endedPins`, `packages/shared/src/employment.ts`; status TERMINATED and the end date past in the employee's branch time zone) is removed from the terminal with its fingerprints and faces (`removeZkUsers`), whichever branch the terminal is in. An ID that a newer employee holds is kept. Punches and the employee record stay.

### 2.2 Protocol details that were learned the hard way

These are implemented in `packages/punch-core/src/zkteco/` and are easy to break:

- `node-zklib` assumes 40-byte attendance records, but this terminal uses **49-byte records**; the library's decoder produced garbled punches. `attendance.ts` (`decodeAttendanceLogs`, `detectRecordSize`) decodes the raw reply itself for TCP connections. UDP connections keep the library's decoder.
- User records are **72 bytes**: uid at offset 0, role at 2, password at 3, name at 11 (24 bytes), card at 35, flags at 39 to 47, user id (the PIN, as text) at 48 (24 bytes). `users.ts` reads and writes these.
- Commands used: `USER_WRQ` 8 (write a user), `DELETE_USER` 18, `GET_TIME` 201, `SET_TIME` 202, `REFRESHDATA` 1013, `ENABLEDEVICE` 1002, `CANCELCAPTURE` 57, `STARTVERIFY` 60, `REG_EVENT` 500, `EXIT` 1001.
- ZK time is packed as `((yy*12*31 + (mm-1)*31 + (dd-1)) * 86400) + h*3600 + m*60 + s` (the device's wall clock, no time zone).
- The terminal's clock once fell back to the year 2000 after a power loss, which gave every punch a useless date. `clock.ts` (`syncZkClock`) reads the terminal clock and, if it is wrong, sets it to the branch time zone. This was only enabled after the user explicitly approved changing the device clock.
- The terminal sometimes pushes the same person many times; duplicates within 60 seconds are ignored by the attendance engine (`DUPLICATE`), and storage is unique on (device, PIN, time).
- A transient `Connecting to 192.168.1.135:4370 timed out after 15s` seen once was a one-off network timeout (the terminal answered pings and port 4370 right after). The red text in the Devices page stays until the next successful pull clears `last_sync_error`.

### 2.3 Adding people (both directions, ZKTeco)

**App to terminal (an employee is added in the app).**
1. `EmployeesService.createEmployee` / update calls `DeviceSyncSignal.request(organizationId)`.
2. `DeviceSyncService.requestOrganization` waits 2 s (to batch several changes), then `syncAll(organizationId)`.
3. For each `ZKTECO_PULL` device of the company, `syncDevice` reads the terminal's users (`readZkUsers`), imports anyone missing into the app, then computes `employeesFor(device, pinsOnDevice)`: all ACTIVE employees of the terminal's branch whose PIN passes the device PIN rule (`pinDeviceProblem`, letters and digits, up to 9 for ZKTeco).
4. `writeZkUsers` adds new people and brings existing ones up to date. A person whose PIN is not valid for the terminal is reported once in the API log ("Change the User ID").
5. The photo uploaded in the employee form is treated as the face for the device (user decision); whether the terminal accepts a face template from a photo over this protocol was never confirmed (ADMS `BIOPHOTO` was offered as a follow-up and not built).

**Terminal to app (a person was enrolled on the terminal).**
`importMissingEmployees` creates an employee for every user on the terminal whose PIN no employee owns (leavers count as owners). New employees get: first/last name split from the device name (`splitDeviceName`), `employeeCode = devicePin = the device PIN`, the card number if present, `devicePrivilege` ADMIN/USER, the terminal's branch, and the department **"Unassigned"** (created on demand per branch; HR moves people later).

**Deleting.** When an employee is deleted in the app, `DeviceSyncSignal.personRemoved` removes the PIN from the ZK terminals of the branch (`removeZkUsers`), otherwise the next sync would re-import the person. This removal is for ZKTeco terminals only and is the only place the app deletes anything on a device; it never touches the Timmy device.

### 2.4 The User ID

The user asked for an automatic User ID: the employee's device PIN and employee code are the same number, generated by `suggestPin` (highest numeric PIN in use plus one, at least 1001, leavers included). Rules are in `packages/shared/src/pins.ts` (`DEVICE_PIN_RULES` keyed by `devices.protocol`).

---

## 3. Timmy terminal (192.168.1.24): two ways to talk to it

The device's web page is titled "AI Biometric Device Management System". The vendor SDK (a rar with Java, PHP, Python and C# samples plus the "websocket+json protocol" PDF) was unpacked read-only and **nothing from it was run**. The protocol PDF text was extracted with a throwaway Python container.

### 3.1 HTTP API (used for pull, `TIMMY_HTTP`)

`POST http://<ip>:<port>/api` with a JSON body that always contains the web admin password:

```json
{ "password": "<device web password>", "cmd": "getlog", "index": 0 }
{ "password": "<device web password>", "cmd": "getuserlist", "stn": 1 }
```

- Found by reading the device's own static page scripts (`login.js`, `userlist.html`, `logview.html`). The web page stores the password in a cookie called `pwd` and sends it in every command.
- A wrong password gives `{"result": false, "msg": "password error"}`; the first attempt failed this way because the saved password was wrong. A stale red "password error" can remain on the Devices page after the password is fixed until the next pull succeeds.
- `getlog` pages by `index`; the reply has `count`, `from`, `to`, `record[]`. The next index is `to + 1` while `count > to + 1`. Records have `enrollid`, `time` (device-local `YYYY-MM-DD HH:mm:ss`), `mode`, `inout`, `event`, `name`, optional `photourl`.
- `getuserlist` starts with `stn: 1`; continue with `stn: 0` while `to < count`. Records include `id`, `name`, `card`, `admin`, `department`, and flags for fingerprint/face/palm.
- Dangerous commands exist on the same API (`deleteusers`, `cleanlog`, `setuserinfo`, init and reboot). **The app never sends them.** The drivers contain exactly two commands, `getlog` and `getuserlist`, and say so in a comment.
- `devices.device_password` (new column, plaintext, never returned by the API; the list endpoint only exposes `hasDevicePassword`) stores the password. Editing a device with an empty password field keeps the saved one.
- The worker passes `PullTarget { ip, port, password, since }` to the driver; for a device that was pulled before, only the newest 1000 records are re-read (`RECENT_RECORDS`), the first pull reads everything.

### 3.2 WebSocket (used for live punches and adding people, `TIMMY_WS`) - current setup

This is what the user chose because the product will run in the cloud, where a server cannot reach devices on private office addresses. With WebSocket the device connects OUT to the server, so no inbound port or VPN is needed at the office.

**Server side.** `apps/api/src/modules/device-sync/mini-ws.ts` is a small hand-written RFC 6455 WebSocket server (handshake, framing, masking, fragments, ping/pong, close, 16 MB limit). It was written by hand because the lockfile is frozen (`pnpm install --frozen-lockfile`) and no `ws` package was available. `timmy-ws.service.ts` (Nest provider in `DeviceSyncModule`) listens on `DEVICE_WS_PORT` (default `7788`; `0` turns it off). Docker publishes `7788` (see `docker-compose.yml`, api service).

**Device side (done by the user on the device's web page):** set the server address to the server's LAN address (`192.168.1.129`) and port `7788`. The device then connects as a WebSocket client; no password is involved on this link.

**Messages from the device and our replies** (all JSON text frames):

| Device sends | We do | We reply |
|---|---|---|
| `{"cmd":"reg","sn":"<serial>", "devinfo":{...}}` | Look up the device by serial number (`devices.serial_number`). Accept only an active device with `protocol = TIMMY_WS` in a non-cancelled company. Remember the connection. Mark it live. | `{"ret":"reg","result":true,"cloudtime":"YYYY-MM-DD HH:mm:ss"}` where cloudtime is the **branch's local time** (the device sets its clock from it). Unknown serials get `{"ret":"reg","result":false,"reason":1}` and are disconnected. |
| `{"cmd":"sendlog","sn","count","logindex","record":[{enrollid,time,mode,inout,event,...}]}` | Convert to standard punches and call `storePunches(db, ctx, punches, "DEVICE_PUSH")` (device-local time is converted with the branch time zone), then tell the browsers a punch arrived. | `{"ret":"sendlog","result":true,"cloudtime":...}` and, when the device sent `logindex >= 0`, also `count` and `logindex`. If storing fails, `result:false` so the device resends. |
| `{"cmd":"senduser","sn","enrollid","name","backupnum","admin","record":...}` (one message per credential, so a person can arrive several times) | Collect distinct `enrollid` and name for 2 s, then import unknown people as employees (`DeviceSyncService.importUsers`). | `{"ret":"senduser","result":true,"cloudtime":...}` |
| replies with `"ret"` (`getuserlist`, `setusername`, ...) | `getuserlist` replies fill the list of IDs known to be on the device. Other replies are only logged (refusals are warned). | none |

Anything sent before a successful `reg` is refused. Messages of one connection are processed strictly in order.

**What we ask the device:** right after `reg` the server sends `{"cmd":"getuserlist","stn":true}`, then `{"cmd":"getuserlist","stn":false}` for each further page until `to >= count` (at most 200 pages), collecting every `enrollid` into `known`. Only when this list has been read completely is the device marked `listRead`.

### 3.3 Adding an employee to the Timmy device (how "add" works)

1. An employee is created or changed in the app. `DeviceSyncSignal.request(orgId)` now supports several listeners (it was changed from one listener to a list); `TimmyWsService` registers itself.
2. `pushOrganization(orgId)` runs `pushMissing(link)` for every connected `TIMMY_WS` device of that company whose user list has been read. `pushMissing` is also called once when the list read finishes after a (re)connect.
3. `pushMissing` selects the ACTIVE employees of the device's branch whose `device_pin` matches `^[0-9]{1,9}$` and that are **not in `known`** (not on the device).
4. For those people it sends, in batches of 50: `{"cmd":"setusername","count":N,"record":[{"enrollid":<pin as number>,"name":"<first last>"}]}`. The name goes through `deviceName()` (shared package) which cleans it for the terminal.
5. Their IDs are added to `known` at once so they are not sent twice.

Safety rules, deliberate and important:
- Only people **missing** from the device are sent. Because the full user list is read first, nobody already on the device is overwritten.
- Adding never sends `deleteuser`, `initsys`, `cleanlog` or `reboot`. The only deletions are the two cases under "Deleting an employee" and "People who have left" below.
- No face, fingerprint or card is sent. The person enrolls their face on the device afterwards.

**Not verified:** whether a real Timmy terminal actually creates a new user from `setusername` for an ID it has never seen (the vendor's own sample uses `setusername` only to name an existing ID; `setuserinfo` with a credential would be needed to create one). The command was only exercised against a simulator. If it turns out not to create users, the fallback is `setuserinfo` with `backupnum` 10 (password) or 11 (card), which writes a credential and therefore needs a product decision.

### 3.4 Reading people from the Timmy device into the app

- Over WebSocket: `senduser` (above) imports unknown people.
- Over HTTP pull: `DeviceSyncService.syncDevice` has a branch for `TIMMY_HTTP` that calls `readTimmyUsers` (`packages/punch-core/src/timmy/users.ts`) and then `importMissingEmployees` only. Nothing is written back to the device. (This is why `pullDevices` includes both `ZKTECO_PULL` and `TIMMY_HTTP`, while the delete-from-device and live-link code filter to `ZKTECO_PULL`.)
- Result on the real device: 44 people from the Timmy device were imported as "Unassigned" employees (50 employees in total at that point), and about 17,700 historic punches (from 2024-09-04) were imported by the first HTTP pull.
- Imported people are normal users: the device's admin flag is deliberately not copied.

### 3.5 Punch data quirks of the Timmy device

- `enrollid = 0` records are **door events with no person** (the vendor PDF: event 2 means the exit button opened the door). About 9,000 of them were stored before this was understood. They are now skipped by both drivers (`enrollid` 0 and 99999999, the "unknown face" marker). Because the `punches` table is append-only (trigger `punches_append_only_trg`), the old rows cannot be deleted; the Punches list, today's counts and the Unknown PINs query filter out `device_pin = '0'` instead (`punches.service.ts`, `pins.service.ts`).
- Recognition method: the device sends `mode`. Per the vendor sample: **1 fingerprint, 2 password, 3 card, 8 face** (a note elsewhere in the same PDF lists another order; the sample matches the real data, where 8 is the common value and the user said nobody uses cards). The first mapping that was shipped guessed `0 fp / 1 card / 2 password` and was wrong (it showed Card for fingerprint punches); it was corrected. `packages/punch-core/src/timmy/verify.ts` maps new punches into `punches.verify_mode`. For punches stored before the mapping existed (their `verify_mode` is null and cannot be edited), `punches.service.ts` derives the method in SQL from `raw_payload->>'mode'`.
- Times are device-local wall clock; `storePunches` converts with the branch time zone.

### 3.6 Live Online / Offline status

- `DeviceLiveStatus` (in `device-sync-signal.ts`, global module) is an in-process map of deviceId to online plus an rxjs event stream.
- `TimmyWsService` sets a device online on `reg` and offline when the socket drops. It also pings every 30 s and updates `last_seen_at`. `DeviceRealtimeService` does the same for the ZK live socket (online after connecting, offline on close or failed connect).
- `GET /api/devices/stream` (Server-Sent Events, permission `devices` read) sends a `snapshot` first, then `status` events `{deviceId, online}`, with a heartbeat; it ends after 15 minutes and the browser reconnects.
- `GET /api/devices` returns `liveOnline` (true, false, or null when the server cannot tell).
- Web: `apps/web/src/features/devices/hooks/useDevicesLive.ts` writes events into the TanStack Query cache; `getConnectionStatus(lastSeenAt, liveOnline)` in `DevicesView.tsx` prefers the live value and falls back to the old "seen within 100 s" rule.
- Per API process only. With several API copies a Postgres LISTEN/NOTIFY bridge would be needed.

---

## 4. Database and configuration changes

Schema is pushed with `drizzle-kit push` (the `db-init` container), then `db:rls`. New columns (all nullable or defaulted, so existing rows are fine):

| Table | Column | Purpose |
|---|---|---|
| `devices` | `device_password varchar(255)` | Timmy web admin password; never returned by the API |
| `users` | `time_format varchar(3) default '12h'` | The person's 12-hour / 24-hour choice |
| `time_tables` | `checkin_start`, `checkin_end`, `checkout_start`, `checkout_end` (`time`) | Punch times of a timetable (see 5) |
| `roster_days` | the same four columns | Snapshot of those times when a day is locked |

Environment and ports:

- `DEVICE_WS_PORT` (default 7788, published by Docker). `0` disables the Timmy listener.
- `DEVICE_USER_SYNC_SECONDS` (default 60), `DEVICE_REALTIME` (`false` turns the ZK live link off), `PULL_INTERVAL_SECONDS` (worker, default 60).
- The Windows firewall had **no rule** for TCP 7788. If the Timmy device cannot connect, allow inbound TCP 7788. (A later check showed the device connected and sending punches, so this was not needed on that machine.)
- For the cloud, put a reverse proxy with TLS in front of 7788. Whether the Timmy firmware supports `wss://` is unknown. The protocol has no secret, so security rests on the serial number and the registered-device check; consider an IP allow-list.

---

## 5. Timetable punch times and the attendance engine

User request: let a timetable decide which punches count and when someone is late, keeping the UI simple (the vendor software they compared against uses a form with about 24 fields).

Final semantics (three boxes, all filled in automatically from Starts and Ends, all stored in `time_tables`):

| Box | Column | Default for 09:00 to 18:00 | Effect |
|---|---|---|---|
| Earliest check-in | `checkin_start` | empty (no limit) | Punches before it are ignored (`OUTSIDE_WINDOW`) |
| On time until | `checkin_end` | start + 5 min (09:05) | Arriving after it is **late**, counted from the shift start in full minutes. Never "absent" because of this box. It replaces the rule set's late grace for that shift. |
| Latest check-out | `checkout_end` | end + 4 h (22:00) | Punches after it are ignored |

- `checkout_start` is still a column but unused (always sent as empty). Leaving early is "early leave" automatically (end minus the last punch).
- Engine: `packages/shared/src/attendance.ts` step "3b" drops punches outside earliest/latest only when those are set; `lateGrace` uses `window.checkInEnd - window.start` when set, otherwise the rule set's grace. `packages/shared/src/shifts.ts` has `timeTableWindowProblem` (messages such as "On time until must be at or after the start time.") used by the API (`shifts.service.ts`) and the web form. Tests: `packages/shared/src/attendance.test.ts` (99 shared tests passed).
- API: `CreateTimeTableDto` accepts `checkInStart`, `checkInEnd`, `checkOutStart`, `checkOutEnd` (empty string clears); `RosterService` snapshots them into `roster_days` when a day locks; `AttendanceInputsService` reads live or recorded values.
- Web: `TimeTableDialog.tsx` (two columns, size xl), `DayPlan.tsx` (timeline: green on time, red late, blue shift, amber break, orange counted-after-end, plus plain sentences), summary line in `TimeTablesSection.tsx`.
- Existing timetables have no values saved and keep their previous behaviour. A timetable edited in the form shows and saves the defaults.

---

## 6. UI work done the same day (so another AI does not redo or undo it)

- **`TimePicker`** (`packages/ui/src/components/time-picker.tsx`): a typed box plus a dropdown with Hour and Minute lists, an AM/PM column in 12-hour mode, Now and Confirm. Accepts `9`, `930`, `9:30 pm`, `18:30`. Replaced every `<input type="time">`.
- **`Select`** (`packages/ui/src/components/select.tsx`) was rewritten as a custom dropdown (`SelectBase`): same API as a native select (option children, `value`, `onChange(e)` with `e.target.value`, `required` through a hidden input), check mark, groups, disabled rows, search above 10 options. `FilterSelect` and the last raw `<select>` elements use it. No native selects remain.
- **`MultiDropdown`** (`multi-dropdown.tsx`): multi-select with tags, used for timetable breaks.
- **`EmployeeMultiPicker`** (`apps/web/src/features/shifts/components/EmployeePicker.tsx`): dropdown with checkboxes, Select all shown, Clear, chosen tags. The server route `GET /shifts/assignments/employee-options` accepts `limit` (default 20, max 300) because the old list only showed 20 people.
- `Popover` content z-index is `110` (above dialogs at 100). `FormDialog` sizes were widened one step.
- **Shifts tabs are URL routes**: `/shifts/breaks`, `/shifts/timetable`, `/shifts/shifts`, `/shifts/assign`, `/shifts/calendar` (`App.tsx` has `/:tab/:sub`; `ShiftsView.tsx` reads `sub`).
- **12 / 24 hour setting**: `packages/ui/src/time-format.ts` holds the choice (module state + `useSyncExternalStore`, cached in localStorage key `biometric-time-format`) and the helpers `formatClock`, `formatInstantTime`, `formatInstantDateTime`, `timeFormatOptions`. The signed-in person's choice is stored in `users.time_format` (`PATCH /api/auth/me/preferences`, returned by `/auth/me` and login, applied in `AuthContext`). `App.tsx` keys `<Routes>` on the format so pages redraw. Settings has a **Display** tab (`DisplaySettings.tsx`, URL tab id `display`). Used by punches, attendance, shifts, reports (time and datetime columns), dashboard clock, devices, requests, alerts, messages, audit log. Not converted: CSV exports and the very short calendar codes such as `9-18`.
- Earlier in the same session (summarised): dashboard with real data, employee register/edit/delete with new fields and photo, URL routes per page, common `FormDialog`, the blue redesign and sidebar, "Incomplete" rule for a missing check-out and a 5-minute minimum stay, Late comers filter, Shifts page as tabs with the first tab renamed "Timetable", "Shift today" column in the employee table.

---

## 7. Operating the stack and known pitfalls

- Everything runs in Docker: `docker compose build <service>` then `docker compose up -d <service>`. Schema changes need `docker compose build db-init` and `docker compose run --rm --no-deps db-init` (an old image silently skips new columns). Pushes also run `db:rls`.
- **After recreating the `api` container, restart `web`** (`docker compose restart web`). nginx resolves the `api` address once at start; otherwise every `/api` call returns 502 while the API is healthy on port 4000. A permanent fix (nginx `resolver` plus a variable `proxy_pass`) was offered and not done.
- Local `pnpm` was broken on the host (`pnpm.exe` wrapper path error) and the repo has no host `node_modules`, so type checks happen inside the Docker builds. Shared tests were run with `node --experimental-strip-types --test packages/shared/src/*.test.ts`.
- Docker Desktop sometimes dropped the engine connection mid-build (`error reading from server: EOF`) or stopped; start Docker Desktop and re-run the build.
- Editing files with scripts: on Windows the files use CRLF in places; the helper scripts normalise to LF and restore CRLF. Avoid `String.replace` with a replacement string containing `$` patterns (use a function replacer); heredocs with backticks or quotes break in the shell tool, so write scripts to files instead.
- Demo logins: corporate ID `mphasis-demo`, user `admin`, password `admin123` (seed data; see `CLAUDE.md`). The Timmy device's own web password is NOT in this repository; it lives in `devices.device_password`.

## 8. Not verified / open items

- A real Timmy terminal creating a new user from `setusername` (3.3).
- Face templates from the employee photo to either terminal.
- The Timmy firmware's behaviour when the server is offline (whether it keeps and re-sends punches); pull (`TIMMY_HTTP`) is the backup, but a device registered as `TIMMY_WS` is not pulled by the worker. Switching its record to pull mode would restore the backup.
- `wss://` support and an allow-list for cloud use.
- Mode `0` for a real person on the Timmy terminal (only door events were seen with mode 0) maps to "Other".
- Per-device Postgres LISTEN/NOTIFY bridge for several API copies (live status and punch events are per process).
- Weekly overtime and comp-off, payroll lock (listed in `CLAUDE.md`, unchanged).

---

## 9. Cloud deployment for many clients (decided 2026-11-18)

The product runs once, in the cloud (`biotec.techon.ae`, Ubuntu with host nginx 1.24), and many clients' terminals connect to it. What was learned from the first real cloud attempt:

- The Timmy terminal's server screen has: Server Req, Use domainNm, DomainNm, Server IP, SerPortNo, Heartbeat, Server approval. With "Use domainNm = Yes" it connects to the domain and port it shows and the Server IP is ignored. It speaks plain `ws://` (no TLS option is known).
- The cloud server's firewall only let ports 80 and 443 in, so connections to 7788 timed out (a firewall drop, not a refusal). Office networks almost always allow outbound traffic to any port, so the fix is on the server, once, not per client.
- The competing product (BioTime, `http://biotimedxb.com:8007/`) uses a non-standard port the same way: the vendor's app listens on a port of its own and every client points terminals at it. It is a common default, not a security feature.

Chosen design (one setup on the server, nothing per client except the device's own server screen):

1. **Use port 80 through nginx instead of opening a new port.** Add a server block for a device subdomain (create the DNS A record `device.biotec.techon.ae` -> the server) that forwards WebSocket upgrades to the API's `127.0.0.1:7788`:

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
       }
   }
   ```
   Do not redirect this server block to https: the terminal cannot follow a redirect.
2. **Publish 7788 to the host only.** In production `docker-compose.prod.yml` publishes `127.0.0.1:7788:7788` for the api (the VPS never builds: push to `master` and the deploy pipeline pulls the new images; see `docs/DEPLOYMENT.md` section 9). On a developer machine `DEVICE_WS_BIND` controls the published address.
3. **Each client**: register their terminal in the app (serial number exactly as printed, device type Timmy, "Device sends punches to server"), then on the terminal set `Server Req = Yes`, `Use domainNm = Yes`, `DomainNm = device.biotec.techon.ae`, `SerPortNo = 80`. No VPN, no router changes, no fixed IP.
4. **Tenancy is by serial number**: `devices.serial_number` is unique across all companies, so a connection resolves to exactly one company through its device record. A serial that is not registered, inactive, of another protocol or in a cancelled company is refused.

Hardening that is in the code for a public listener (`timmy-ws.service.ts`, `mini-ws.ts`):

- The real client address is read from `X-Forwarded-For` when the connection comes from a private/loopback address (the proxy), otherwise the socket address is used.
- A connection that does not send `reg` within 20 s is closed (scanners, browsers).
- 10 refused attempts from one address within 10 minutes ban that address for 15 minutes; an address can hold at most 100 open connections.
- Caveat: the protocol has no secret, so anyone who knows a registered serial number could connect as that device. Mitigations to add per client if needed: an allow-list of the client's office public IP per device, and asking the vendor for a shared secret or `wss://`. On the local Docker Desktop test machine every LAN client appears as the Docker gateway address (172.18.0.1), so the ban would hit all of them at once; this only matters for local tests.

---

## 10. Domain mode: the terminal talks in plain web requests (`POST /pub/api`)

Found on 2026-11-18 from a real capture (nginx request-body log on the cloud server). A Timmy/AiFace terminal (model `AiFace`, firmware `ai806_fp06v_v5.22`) behaves differently by how its Server screen is set:

- **Use domainNm = No** (Server IP + port): it opens a WebSocket (section 3.2).
- **Use domainNm = Yes** (DomainNm + SerPortNo): it sends the SAME JSON messages as plain HTTP, `POST /pub/api` with `Content-Type: application/json`, retries about every 3 s (heartbeat 3) and takes the reply from the response body. The first message is `{"cmd":"reg","sn":"<serial>","devinfo":{...}}`. The vendor samples/PDFs do not describe this mode (they only show WebSocket on `/` and `/pub/chat`), so it was learned from the capture.

Implemented in `timmy-ws.service.ts` (`handleHttp`) with the HTTP hook in `mini-ws.ts` (`startMiniWsServer(..., onHttp)`), on the same listener (`DEVICE_WS_PORT`, so the nginx block for `device.biotec.techon.ae` needs no change):

- The device record is the same: type Timmy, "Device sends punches to server" (protocol `TIMMY_WS`). The serial number in the message identifies the device (checked on every request, no secret, same abuse guard: refused requests count towards the address ban).
- `reg` is answered with `{"ret":"reg","result":true,"cloudtime":"<branch local time>"}`; `sendlog` stores the punches exactly like the WebSocket path (`storeLog`, shared) and replies like it; `senduser` imports unknown people as employees; any other command is acknowledged with `{"ret":"<cmd>","result":true,"cloudtime":...}`.
- Online/offline: every request marks the device online (`DeviceLiveStatus`) and refreshes `last_seen_at` (at most every 20 s); 15 s without a request marks it offline (the terminal asks about every 3 s).
- **Messages seen from the real terminal in this mode:** `reg` (first, with `devinfo`), then `checklive` (`{"cmd":"checklive","sn":"...","time":"..."}`) about every 3 s as a keep-alive, and `sendlog` for punches. Only these three were seen at first.
- **Commands (hypothesis, to verify on the real terminal):** a plain request/response cannot push a command, so a waiting command rides on the reply to `checklive` (or to a `{ret}` answer): first `{"cmd":"getuserlist","stn":true}`, then `{"cmd":"setusername",...}` for employees missing on the terminal, exactly as over WebSocket (same `known` set, same "only add, never overwrite" rule, same paging). The terminal's answer is expected as a new request `{"ret":"getuserlist","sn":...,"record":[...]}`. The code (`httpLink`, `HttpOutbox`) logs `Sent {...} to terminal <sn> in a web reply`; if the terminal does not answer with a `{ret}` request, it ignores commands in replies and only punches (`sendlog`) and keep-alives work. Then employees can only be read through IP mode (WebSocket) or the device's own HTTP API.
- **Verified on the real terminal (2026-11-19):** it answers a command that rides on the reply to `checklive` with a new request (`{"ret":"getuserlist",...}` was seen). Its user list has only ids (no names) and in this mode it never sends `senduser` by itself, so after the list is read the app asks `getuserinfo` (`{"cmd":"getuserinfo","enrollid":N,"backupnum":B}`, B = the first credential number seen for that PIN) for every PIN that has no employee, one command per reply, and creates the employee from the answer's `name` (templates in `record` are not kept). Info-level log lines are hidden in production: set `API_LOG_LEVELS=error,warn,log` in the server `.env` to see "Sent ... in a web reply" and "Asked terminal ... for the names" (`main.ts`).
- **nginx must keep the request when the terminal hangs up:** the terminal sends the answer to a command (`{ret:...}`) and closes the connection without waiting for a reply. nginx then logs `499` and, by default, abandons the request before the app sees it (seen: `ret getuserlist` with status=499 and no processing). `proxy_ignore_client_abort on;` in the device `location` block fixes it.
- **Commands go out only on the reply to `checklive`.** The terminal hangs up right after it sends an answer (`{ret:...}`), so a command placed in the reply to an answer is taken from the queue and never delivered. Seen on the real terminal: 43 `getuserinfo` commands, 22 answers (every second one lost). Replies to `{ret}` requests are plain acknowledgements.
- **Punch history:** after the user list is read, the app asks once for everything the terminal stored: `{"cmd":"getalllog","stn":true}`, then `stn:false` for each next page until a page comes back empty (flow taken from the vendor Java sample, `WSServer.getAllLog`). Pages are stored like live punches (door events with id 0 skipped, duplicates ignored). `devices.last_sync_at` is set when the history has been read and stops it from being asked for again (for a TIMMY_WS device that column is otherwise unused). To read the history again, set `last_sync_at` to NULL for the device. Web-request mode delivers one page per `checklive` (about 3 s), so 18,000 records take several minutes.
- **People with no enrollment are invisible:** `getuserlist` lists enrolled credentials (`backupnum` 0-9 fingerprint, 10 password, 11 card, 50 face), so a user registered on the terminal with no face, fingerprint, password or card is not in it. Seen: device reports 51-52 users, the list had 86 credential records for 43 people (43 faces + 41 fingerprints + 2 passwords). Such people appear after they are enrolled.
- **Deleting an employee in the app removes them from the Timmy terminals of their branch** (reverses the earlier "never delete" rule, at the user's request, and only for this action). `DeviceSyncSignal.personRemoved` (several listeners now) -> `TimmyWsService.onPersonRemoved` records the PIN in `device_removals` (new table, unique per organization + branch + PIN, kept until confirmed so a restart or an offline terminal cannot lose it and nobody is re-imported), then, for connected terminals whose user list was read, sends `{"cmd":"deleteuser","enrollid":N,"backupnum":13}` (13 = the whole user; format from the vendor Java sample). The answer `{ret:"deleteuser"}` marks it done; a refusal keeps it open for the next connection. A removal is skipped (and closed) when the PIN is not on the terminal or an employee owns it again. While a removal is open the PIN is not imported or asked for. ZKTeco terminals keep their own removal path (`removeZkUsers`).
- **People who have left** are removed from every connected Timmy (WebSocket) terminal of the company with the same `deleteuser` command: when the user list is read, right after an employee change, and on a timer (`DEVICE_USER_SYNC_SECONDS`), because an employment ends at midnight with no change in the app. Nothing is stored for this: it is worked out from the employee records each time. A refused removal is tried again on the next connection. Terminals read through their web API (`TIMMY_HTTP`) are read only, so nobody is removed from them.
- **Large terminals (500+ people):** the user list is read page by page until a page comes back empty or has nothing new (vendor flow), names are asked one per `checklive` (about 3 s, so 500 people take about 25 minutes; a shorter Heartbeat on the terminal makes it faster), employees are created one at a time, and the app-to-terminal adds go out 50 per command. Tested with a simulated 120-person terminal (3 pages). If the company's plan limits employees, the rest are refused with a warning in the log.
- **Face photos, both ways (credential 50 = face; the terminal's own "Add user" page takes a photo and builds the face itself).**
  - Terminal -> app: `getuserinfo` with `backupnum: 50` returns the face photo as base64 JPEG in `record`. The names step asks with 50 when the PIN has a face, and `requestPhotos` asks for employees that have no photo yet and a face on the terminal. `savePhoto` keeps it as `employee_photos` (JPEG only, within `EMPLOYEE_PHOTO_MAX_BYTES`, never replacing an existing photo).
  - App -> terminal: `pushPhotos` sends `{"cmd":"setuserinfo","enrollid":N,"name":"...","backupnum":50,"admin":0,"record":"<base64 JPEG>"}` (format from the vendor Java sample) for employees of the branch with a JPEG photo who are on the terminal (or were just added) and have no face there (not in the list's credential 50). Never replaces a face that exists. Answers (`{ret:"setuserinfo"}`) are matched in order; a refusal (photo too small/blurry/no clear front face) is logged as a warning and not retried in the same session. A newly uploaded photo triggers a sync (`setPhoto` calls `DeviceSyncSignal.request`). Tested with a simulated terminal; NOT yet with the real terminal: whether it accepts the app's 480 px photos as faces is unknown.
- Cleanup after the capture: remove the `access_log ... devicebody` line from `/etc/nginx/sites-available/device` and `/etc/nginx/conf.d/device-log.conf`, then reload nginx (the body log grows and holds device information).
- Tested locally with a simulated terminal (reg, sendlog with an invalid time and with id 0, other command, unknown serial). Not yet seen with the real terminal at the time of writing.
