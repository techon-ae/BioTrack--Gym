# BioTrack Gym: test report (Ashif's phases)

Date: 15 to 16 December 2026. Tested on a local database (`biometric_gym`) with the demo company `mphasis-demo`. No real terminal, door controller, WhatsApp provider, Cloudinary account or Docker was available. Terminals were simulated with `pnpm device:simulate` and `curl`.

## Summary

| Area | Result |
| :--- | :--- |
| Typecheck (11 tasks), build, lint | Pass (0 errors, 29 warnings that were already there) |
| Shared logic tests (`packages/shared`) | 77 pass |
| API routes (about 35) and all reports | All answered 200 |
| Web pages (24) | All render without a crash |
| New joinee journey (register to cancel) | Pass, 1 bug found and fixed |
| Cancel with refund | Pass |
| Push terminal door access | Pass on the simulator |
| Real hardware, real WhatsApp, Cloudinary, Docker | Not tested |

## 1. Build checks
- `pnpm typecheck`: 11 of 11 tasks pass. CI "Typecheck and Build Verification" passed on PRs 5 to 10.
- `pnpm lint`: 0 errors.
- There is no test runner for the API or the web. Only `packages/shared` has automated tests.

## 2. Settings and WhatsApp screens (phase 7B)
- Saving from the screen reached `/gym-settings` and `/whatsapp-settings`.
- The WhatsApp key is stored and never returned (`hasApiKey: true`).
- Validation refusals work (bad template tags, bad values).
- Test values were reset afterwards.
- General and Devices tabs only save in the browser (no server route yet).

## 3. Devices, check-in, Live Monitor (phase 8)
| Test | Result |
| :--- | :--- |
| Generic JSON punch saved | Pass |
| Same punch twice | Duplicate ignored |
| Unknown User ID | Saved, kept unmatched |
| Time in 2001 | Refused (400) |
| Wrong device secret | 401 |
| ADMS ATTLOG upload (needs `text/plain`) | Pass; verify 1 is fingerprint, 15 is face |
| Live Monitor lists the punches | Pass |
| ADMS INFO and member sync to a simulated terminal | Pass |
| Open door and reboot on a push terminal | Refused with a clear message (by design) |
| Door with no terminal | 409 |

## 4. WhatsApp worker (against a local stand-in gateway)
- Reminder sent to John with the template filled in.
- Daily report sent to the manager number.
- No second send after a restart.
- **Bug found and fixed:** the worker never started the WhatsApp scheduler.

## 5. Member form rules
- With rules on: submit refused without a mobile number.
- Registered member got automatic member number and card number.
- Duplicate mobile (`050-000-0001` vs `0500000001`) gave 409.
- Editing an old member who has no mobile still works.
- Role check: `/members/rules` gave 200 for admin, HR, branch admin and manager, and 403 for the plain member.

## 6. New joinee journey (Amira Khan)
| Step | Result |
| :--- | :--- |
| Register member | Pass |
| User ID went to the terminal | Pass (`DATA UPDATE USERINFO`) |
| Sell Monthly plan 300.00, pay 100.00 | Balance 200.00, invoice MS-000004 |
| A4 and 80 mm invoice PDF | Both generated |
| Fingerprint scan | Saved with correct time zone; Live Monitor: allowed, balance 200.00, 1 visit |
| Second scan, same day | Person Log shows both scans; visits stay 1 |
| Pay more than owed | Refused: more than owed |
| Pay the rest | Balance 0.00 |
| Dashboard | Matches the data |
| Door access with plan | Allowed until the end date, with access-hours slot |
| Freeze (stop) plan with no stop days | Refused (plan rule) |
| Freeze John's plan | "Stopped"; Live Monitor flags his scan |
| Activate again | Allowed again |
| Cancel Amira's plan | "No membership"; reports leave it out |
| Reports (transaction, billing, trainer sessions and others) | Correct |
| Delete member who has history | **Bug:** 500 error. Fixed: now 409 with a clear message (PR 8) |

## 7. Cancel with refund (PR 9)
- Cancel with "give the money back": the 120.00 payment was voided, the Daily report went from 120 to 0, and the line stays marked with the reason.
- The same worked from the cancel dialog in the browser.
- Without the payments delete right the option is hidden, and the server refuses it.

## 8. Push terminal door access (PR 9)
- Rule on: a member with no plan was removed from the terminal (`DATA DELETE USERINFO`).
- Freeze John's plan: removed within about a minute.
- Activate: put back (`DATA UPDATE USERINFO`).
- Rule off: everyone put back.
- **Bug found and fixed:** the blocked marker was lost when the terminal confirmed the delete, so the person was never put back.
- Fingerprints on a push terminal are erased when a member is removed. This was your choice.

## 9. Not tested
- Real ZKTeco and Timmy terminals, doors and access-hour slots on real hardware.
- A real WhatsApp gateway (our message format is our own choice).
- Cloudinary uploads.
- Docker build and run.
- Arabic text and right-to-left layout reviewed by a native speaker.
- Asif's phase 8 checks: money totals across all flows, every role's permissions, and one gym never seeing another gym's data.

## 10. Test logins (local demo database only)
Password for all: `admin123`

| Role | Email |
| :--- | :--- |
| Company Admin | admin@mphasis.com |
| Branch Admin | branchadmin@mphasis.com |
| HR Admin | hradmin@mphasis.com |
| Manager | manager@mphasis.com |
| Member (self service) | employee@mphasis.com |
| Super Admin (sign in at `/super-admin/login`) | superadmin@mphasis.com |

Change these before going live.
