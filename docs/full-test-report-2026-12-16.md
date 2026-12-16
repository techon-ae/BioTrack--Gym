# BioTrack Gym: full system test, 2026-12-16

Run on an isolated copy (own database `biometric_gym_test`, own API on port 4100, demo seed). Your dev database and servers were not touched by the API suites. The test copy has been removed.

## Result

| Suite | Passed | Failed | Real defects |
| :--- | ---: | ---: | ---: |
| 1 Sign-in, roles, Super Admin | 29 | 0 | 0 |
| 2 Members, memberships, payments | 113 | 3 | 2 |
| 3 Inventory and POS | 79 | 6 | 3 |
| 4 Devices, punches, doors, access | 93 | 2 | 1 |
| 5 Reports, settings, security, company isolation | 119 | 3 | 1 |
| Web pages (26 pages, English and Arabic) | 26 | 0 | 0 |
| **Total** | **459** | **14** | **7 small ones** |

Of the 14 failures, 7 were mistakes in my test (wrong expectation) and were re-checked by hand: tax is inside the price (30.00, tax-exempt 28.57), the expiry tab names are `ALL/WEEK/MONTH/EXPIRED`, a punch at 10:00 Dubai is stored as 06:00 UTC (correct), the password reset and change work. The other 7 are real, listed below. **None loses money or data.** No test showed overpaid memberships or sales, negative stock, double stock posting, a duplicate invoice number, or data visible across companies.

## Real defects found (all small)

1. **Impossible dates give a server error (500) instead of a clear message** (medium). `2026-13-45` as join date, `2026-02-30` as membership start, `2026-99-99` as invoice date. The date fields only check the shape `YYYY-MM-DD`, not that the day exists. About 40 such fields across 15 DTO files. One shared validator fixes all of them.
2. **Stock invoice line discount larger than the line is accepted** and posts (no negative total, but it hides a typing mistake).
3. **Product with an empty SKU is accepted** (SKU is not required, but two blank ones are not caught as duplicates, only the first).
4. **Person Log accepts a nonsense `verifyMode` filter** (returns 200 with the full list instead of 400).
5. **Dashboard accepts `expiryDays=3`** (only 7, 10, 15, 30 are meant).

## What was proven to work

- **Sign-in and roles:** wrong password, lock after 5 tries, no user enumeration, case-insensitive email, SQL injection strings, extra fields refused, malformed JSON, logout revokes the session. Each role sees only what it should (HR, Branch Admin, Manager, Member), and only the Company Admin edits roles.
- **Money:** zero, negative, 3-decimal and text amounts refused; paying more than owed refused; 6 simultaneous payments allow exactly one; 8 simultaneous sales get 8 different invoice numbers; 4 simultaneous sales of the last item let only one through; cancelling a sale puts stock back exactly once; cancelling a membership can give the payments back.
- **Stock:** a draft changes nothing; posting adds once; posting twice, editing or deleting a posted invoice refused; voiding reverses once; stock never negative anywhere.
- **Devices and punches:** wrong secret 401, duplicate punch stored once, 2001 and far-future times refused, impossible clock times refused, unknown PIN kept unmatched, 600-line and 3000-line batches handled, removed device refused then restored, ADMS fingerprint (1) and face (15) codes mapped, garbage lines skipped.
- **Doors and access:** the rule gives the right answer for no plan, paid, owing, expired, future and cancelled members; blocked members are removed from push terminals; visits are counted per day; Live Monitor flags the third visit of a 2-visit plan and a Sunday visit on a weekday plan.
- **Reports and dashboard:** all 13 reports load; export as CSV, Excel and PDF; 93-day limit; reversed or bad dates refused; CSV cells starting with `=` are made harmless; dashboard totals match the database to the cent (the 10.00 difference in receivables is correct: shop sales charged to members).
- **Company isolation:** a second company sees none of the first company's members, memberships, payments, sales, products, punches, devices, plans or doors; it cannot read, edit, cancel or delete them by id; the database itself refuses cross-company reads, edits and inserts; a suspended company cannot sign in and its open sessions stop.
- **Security basics:** HttpOnly and SameSite cookie, no `X-Powered-By`, evil origin gets no CORS permission, 2 MB and 25 MB bodies do not crash it, path tricks give 404.
- **Web:** all 26 pages open with no console error and no `undefined` / `NaN` text; Arabic switches to right-to-left with no sideways scroll.

## Not tested (cannot be tested without outside things)

Real fingerprint terminals and door relays, a real WhatsApp gateway, Cloudinary uploads, Docker, SMTP email, the Arabic wording by a native speaker, performance with thousands of members, Asif's phase-8 money and role checks.

## Suggestions to make it near perfect

**Do first (small, high value)**
1. One shared `@IsDay()` date validator on all 40 date fields (fixes defect 1 and gives clear messages).
2. Fix the four small validation gaps above.
3. Add an automated test layer. Today there is only a typecheck and 77 tests in `packages/shared`. Turn these test suites into a repeatable API test (Vitest + a test database) that runs in CI, so a change that breaks money, stock or isolation is caught before merge.

**Before real customers**
4. Try one real terminal of each brand you will sell. All terminal command text and byte layouts come from public notes; nothing has touched real hardware.
5. Real WhatsApp gateway test (the JSON format is our own choice) and a real SMTP server for password reset and expiry mails.
6. Run Docker once end to end (`pnpm docker:up`); it was reviewed but never run.
7. Back-ups: schedule `pg_dump`, and test a restore. Add a one-page runbook.
8. Move the General and Devices tabs of System settings (kept in the browser only) into the API, or hide them.

**Product polish**
9. Money reconciliation view: a daily "cash book" per payment method that ties payments, refunds and voids to a closing figure; add a staff-shift close.
10. Supplier payments screen (payables currently equal all posted purchases).
11. Member photo capture in the browser (camera) and a printable member card with barcode.
12. Pagination and indexes review at 50,000 members and 1,000,000 punches (load test); add a database index check on the report queries.
13. Audit log view for money edits (payment deletes, cancels, refunds) with who and why, filterable.
14. Have a native Arabic speaker review `ar.ts`; some table cell values and server messages are still English.
15. Rate-limit and alert: email the admin on 5 failed sign-ins, on a terminal offline more than 10 minutes, and when door-access gating removes many members at once.

## Fixed after the test (same day, not yet committed)

- Impossible dates are now refused with a clear 400 on every date field (`IsDay` in `common/decorators/field.decorator.ts`); real dates and 29 Feb 2028 still pass.
- A blank SKU is refused; a nonsense `verifyMode` filter on the Person Log is refused.
- Not changed: the opening-stock discount is ignored by design (opening stock is counted at cost), and the dashboard accepts any expiry window from 1 to the maximum, as coded.
