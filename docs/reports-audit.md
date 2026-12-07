# Reports module audit (Module 14)

Date: 18 Nov 2026. Scope: `packages/shared/src/reports.ts`, `apps/api/src/modules/reports/**`, `apps/web/src/features/reports/**`, and the attendance engine rules the reports depend on (`packages/shared/src/attendance.ts`). Findings were checked against the local Docker database where possible.

Note on the reference screenshots: they are the report menu of another attendance product (Daily, Weekly, Monthly, Summary, Custom Report), not accounting software. Our catalogue already follows the same five groups. The gaps against that menu are listed in section 5.

## 1. Inventory

23 reports, all defined in `REPORT_DEFINITIONS` and served by one endpoint (`GET /reports/:kind`, export at `/:kind/export` as CSV, XLSX or PDF). None has its own table. Two sources:

- **Saved days** (`daily_attendances`, written by the attendance engine): every Daily, Weekly, Monthly and Summary report except Paired punch.
- **Raw punches** (`punches`): Transaction, Time card, First and last, First in last out, Paired punch.

| # | Kind | Current group | Source | Rows | Filter |
|---|------|---------------|--------|------|--------|
| 1 | transaction | Transactional | punches | one per punch | all punches, incl. unmatched PINs |
| 2 | time_card | Transactional | punches | person-day | all punch times listed |
| 3 | first_last | Transactional | punches | person-day | min/max punch |
| 4 | first_in_last_out | Transactional | punches | person-day | first CHECK_IN, last CHECK_OUT |
| 5 | daily_time_card | Daily | days | person-day | all saved days |
| 6 | daily_worked_hours | Daily | days | person-day | worked > 0 |
| 7 | daily_overtime | Daily | days | person-day | overtime > 0 |
| 8 | daily_leave | Daily | days + requests | person-day | status LEAVE |
| 9 | daily_late_in | Daily | days | person-day | late > 0 |
| 10 | daily_early_out | Daily | days | person-day | early > 0 |
| 11 | daily_absent | Daily | days | person-day | ABSENT, final only |
| 12 | daily_paired_punch | Daily | punches | one per check-in | in/out pairs |
| 13 | weekly_worked_hours | Weekly | days | person-week | worked > 0 |
| 14 | weekly_overtime | Weekly | days | person-week | overtime > 0 |
| 15 | monthly_status | Monthly | days | person (grid) | letters per day |
| 16 | monthly_check_in_out | Monthly | days | person (grid) | in-out per day |
| 17 | monthly_worked_hours | Monthly | days | person-month | worked > 0 |
| 18 | monthly_overtime | Monthly | days | person-month | overtime > 0 |
| 19 | monthly_absences | Monthly | days | person-month | absent > 0 |
| 20 | summary_employee | Summary | days | person | counts and totals |
| 21 | summary_department | Summary | days | department of the day | counts and totals |
| 22 | summary_group | Summary | days | current group | counts and totals |
| 23 | summary_leave_balance | Summary | days + requests | active person | taken / waiting |

All 23 return data. None is broken outright; the problems are accuracy and consistency (section 4).

## 2. Proposed categories and ranking

Rank = daily HR use first, then management, payroll, then technical. Existing `kind` keys stay so favorites, "last opened" and links keep working; only the group and order change.

| Rank | Report | Current | Proposed category |
|---|---|---|---|
| 1 | Total time card (daily_time_card) | Daily | **Attendance** |
| 2 | Absent / not in yet (daily_absent) | Daily | Attendance |
| 3 | Late in | Daily | Attendance |
| 4 | Missing punch (new) | - | Attendance |
| 5 | Early out | Daily | Attendance |
| 6 | Leave (daily_leave) | Daily | Attendance |
| 7 | Monthly status grid | Monthly | **Monthly registers** |
| 8 | Monthly check in and out | Monthly | Monthly registers |
| 9 | Monthly absences | Monthly | Monthly registers |
| 10 | Employee attendance summary | Summary | **Summaries and payroll** |
| 11 | Payroll attendance summary (new) | - | Summaries and payroll |
| 12 | Department attendance | Summary | Summaries and payroll |
| 13 | Group attendance | Summary | Summaries and payroll |
| 14 | Leave taken and pending (summary_leave_balance) | Summary | Summaries and payroll |
| 15 | Worked hours (daily / weekly / monthly) | 3 reports | **Hours and overtime** |
| 16 | Overtime (daily / weekly / monthly) | 3 reports | Hours and overtime |
| 17 | Shift schedule vs actual (new) | - | Hours and overtime |
| 18 | Transaction | Transactional | **Punch logs** |
| 19 | Time card (raw) | Transactional | Punch logs |
| 20 | Paired punch | Daily | Punch logs |
| 21 | First in, last out | Transactional | Punch logs |
| 22 | First and last | Transactional | Punch logs |

Device health (machine online/offline, sync errors, unknown PINs) already has pages under Devices and Biometric PINs. It should be linked from the reports home, not copied as reports.

## 3. Duplicates and overlap

- **"Time card" vs "Total time card".** The names are near-identical but the reports are different (raw punch list vs computed day). Rename the raw one to **"Punch times"**.
- **First and last vs First in, last out.** In this database every punch has state `UNKNOWN` (18,006 of 18,006), so both reports give the same answer. Keep both only while some machines send in/out states. Otherwise, merge them into one report with a "use in/out state" switch.
- **Worked hours and Overtime exist three times each** (daily, weekly, monthly): six reports for two questions. Proposal: one "Worked hours" and one "Overtime" report, each with a **Per day / Per week / Per month** switch. The old kinds stay as aliases, so nothing linked breaks.
- **Daily worked hours** is the Total time card minus four columns. It is still useful once it becomes the "per day" view of the merged report.
- **Paired punch** sits under Daily but reads raw punches. Move it to Punch logs.

No report should be removed outright.

## 4. Logic and calculation issues

### P0 Critical

**P0-1. Monthly grids show days outside the viewer's data access and ignore the filters.** File: `queries/monthly-grid.ts:59-77`.
- **Cause:** The grid picks people with `dayConditions` (scope, branch, department), which is correct. The second query then reads *all* of those people's days, filtered only by company and dates.
- **Leak:** Someone transferred mid-month from branch A to branch B appears in a Branch A admin's grid with their branch B days as well. That breaks the rule that the old branch keeps only its own days.
- **Wrong counts:** With a department filter, the grid shows other departments' days, and the Present/Absent counts include them. So the Status grid can disagree with the Employee attendance summary for the same person and month.
- **Not visible locally yet:** no one in the local data has days in two branches, so it is latent here, but the code path is certain.
- **Fix:** add `dayWhere(scope)` and the branch and department filters to the days query.

### P1 High

**P1-1. App (web) punches are labelled "Device"** in the Transaction report (`punch-reports.ts:33`). The CASE only tells MANUAL apart from everything else, so source `WEB` falls into "Device". Fix: label WEB as "App".

**P1-2. People still at work today count as "Incomplete".**
- **What happens:** The engine saves a running day with a check-in and no check-out as `INCOMPLETE` + `provisional` (10 such rows now). Total time card shows "Incomplete" for everyone currently at work.
- **Summaries:** `SUMMARY_COLUMNS` counts these days in "Incomplete" (it excludes provisional days only from Absent).
- **Why it matters now:** Daily reports now open on Today, so this is what HR sees first.
- **Fix:** show a running day as **"At work"**, and leave provisional days out of the Incomplete count, the same way Absent is handled.

**P1-3. The Absent report on Today is always empty.**
- **What happens:** It lists final ABSENT days only. During the day, the engine stores no-shows as `NOT_IN` (78 rows now), so they never appear.
- **Fix:** when the range includes today, include `NOT_IN` rows marked "Not in yet". That is the list HR wants in the morning.

**P1-4. Raw punch reports disagree with attendance.** First in/last out, First and last, and Paired punch ignore two engine rules:
- **Duplicates:** punches within 60 s of the previous one are dropped as duplicates.
- **Minimum stay:** a last punch less than 5 min after the check-in is not a check-out.

Example from this database: 22 saved days are INCOMPLETE with two punches 2-4 minutes apart (e.g. 06:15:32 and 06:17:23). First in, last out shows them as in 06:15, out 06:17, 2 min, while Daily attendance says Incomplete. Paired punch also reports a double tap at the device as one "Open" check-in plus a pair.

Fix: these reports stay raw by design, but they need a "Raw punches" note in the header. Paired punch should also apply the 60 s duplicate rule.

**P1-5. Leave "Days waiting" counts calendar days; "Days taken" counts working days.** Taken is saved LEAVE days, so weekends and holidays are not counted. Waiting is the request's whole date span, so they are. Over a week with a weekend the two columns are not comparable. Fix: count waiting days only on days that are not weekends or holidays for that person's rule set (reuse `dayTypeFor`), or label it "calendar days".

**P1-6. Exports drop filter context.** The PDF header lists only the search text, not the branch, department or group, so a printed department report does not say which department it covers.

### P2 Medium

- **P2-1. Leave balance:**
  - It lists only people who are ACTIVE now, so anyone who left during the range is missing.
  - Its "taken" subquery does not apply `dayWhere`, so a branch admin sees leave days taken while the person was in another branch.
- **P2-2. Two branch/department rules side by side.**
  - Punch reports filter and show the person's **current** branch and department.
  - Day reports use the branch and department **of the day**.
  - Weekly, monthly and summary-per-person filter by the day's branch but display the current one.

  This is documented, but nothing on screen says so. Add a one-line note under the filters for punch reports.
- **P2-3.** The monthly grid's "Present" count excludes half days and has no Leave, Late or Overtime totals. HR reading the grid for payroll still needs the summary report.
- **P2-4.** Summaries have late totals but no early-out totals (days and minutes). Punctuality needs both.
- **P2-5.** No undertime figure exists (worked short of the shift length). The engine does not compute it, so adding it means an engine change, not just a report change.
- **P2-6.** A range that includes today mixes final days with running ones in every total, without saying so. Show a "Today is still running" note when `to >= today`.

### Checked and correct

- **Shift and status rules (engine):** night shifts are assigned to their start day, grace minutes are applied, holiday wins over weekend wins over leave, there are no rows outside the employment dates, and locked roster days are used.
- **Manual punches:** they count only while their request is APPROVED (punch reports join the request).
- **Unmatched PINs:** they appear only to people with whole-company access (`employeeWhere` drops null employees).
- **Time zones:** local dates come from the branch time zone, and the UTC pre-filter windows (-1 day, +2 days) cover every offset.
- **Weekly reports:** they start on Monday (`date_trunc('week')`).
- **Monthly reports:** they widen to the whole calendar month.
- **Monthly absences:** they exclude the running day.
- **CSV export:** it is formula-safe and has a BOM so Excel reads UTF-8.

## 5. Missing reports

| Report | Why / who | Contents | Filters | Decision it supports |
|---|---|---|---|---|
| **Missing punch** (P1) | HR, every morning: days needing a manual punch | person, date, first in, what is missing (no out / single punch), "Add punch" action | dates, dept, group | which corrections to make before payroll |
| **Payroll attendance summary** (P2) | Payroll, month end | present, half days (as 0.5), leave, holidays, weekends, absent, **payable days**, late/early totals, OT hours | month, dept, group | pay and deductions |
| **Shift schedule vs actual** ("Scheduled log" in the reference) (P2) | Supervisors | shift name, scheduled start/end, actual in/out, late/early, status | dates, shift, dept | schedule adherence |
| **Punctuality summary** (P2) | Management | per person/department: late days, late minutes, early days, early minutes, % on time | dates, dept | coaching, policy |
| **Multiple worked hours / breaks** (reference) (P3) | Rarely needed | each in-out segment and break | dates | Paired punch already covers it; add a break column instead of a new report |
| **Attendance trend** (P3) | Management | present/absent/late % per day or week as a chart | dates, dept | absenteeism trends |

Not proposed: leave balance with yearly allowance (leave types do not exist yet), device sync reports (already on the Devices and PINs pages).

## 6. UI/UX recommendations

1. **Summary strip above every day report (P2):** 3-5 numbers from the same query (e.g. Present, Late, Absent, Not in yet), using `StatCard`. Use a small strip, not a dashboard.
2. **Category names that say what they're for (P1):** Attendance, Monthly registers, Summaries and payroll, Hours and overtime, Punch logs, in the ranked order from section 2. Put the 3-4 most used reports on the Home view as quick links.
3. **Period switch** (Per day / week / month) on the merged Worked hours and Overtime reports (P2).
4. **Filters (P2):**
   - Add designation and shift to the filter bar.
   - Show the active filters as removable chips on the report and in the PDF header.
5. **Status display (P1):** "At work" and "Not in yet" badges for today, plus the tooltip on grid letters (done).
6. **Print (P3):** the PDF already exists, so add `@media print` styles that hide the sidebar and filter chrome for browser printing.
7. **Reports list (P3):** hide the Category column inside a single category; show the description under the name on mobile.

## 7. Performance

- **Fine for now:**
  - Each report is one SQL query with `count(*) OVER ()`, LIMIT and OFFSET.
  - The range is capped at 93 days.
  - Indexes exist for (org, date), (org, branch, date), (employee, date) and punches (org, time) and (employee, time).
  - No repeated calls were found on the web side (TanStack Query keys include every filter).
- **P2-7. PDF export renders up to 50,000 rows in memory with pdfkit.** A 50k-row PDF is several hundred pages and can use a lot of API memory. Cap PDF at about 5,000 rows (CSV and XLSX keep 50,000), or stream it.
- **P2-8.** `count(*) OVER ()` makes Postgres build the whole result before it can return page 1. That is acceptable at 93 days, but it will slow down for large companies on the punch reports. Revisit if a company has more than 2,000 people.
- **P3-1.** There is no (org, department, date) index on `daily_attendances`, so department-scoped viewers use the org/date index plus a filter. Add one only if department-scoped users are common.
- **P3-2.** Leave balance runs two correlated subqueries per person. They are fine with the existing indexes, but could be one grouped join.

## 8. Testing status

- **Not run in this audit:** `pnpm` does not start in this shell and TypeScript is not in `node_modules`. Builds were checked through the Docker web build only.
- **Existing pure tests:** `packages/shared/src/reports.test.ts` and `attendance.test.ts`.
- **To add with the fixes:**
  - `gridCell` (provisional and not-in cases).
  - The leave waiting-days calculation.
  - A SQL-level check that the monthly grid only returns in-scope days. It needs a DB fixture, like `packages/db/src/test-isolation.ts`.

## 9. Proposed navigation

```
Reports
  Home (quick links: Total time card, Absent / not in yet, Monthly status, Employee summary)
  Favorites
  Attendance           Total time card, Absent / not in yet, Late in, Missing punch*, Early out, Leave
  Monthly registers    Status grid, Check in and out grid, Absences
  Summaries & payroll  Employee, Payroll*, Department, Group, Leave taken and pending
  Hours & overtime     Worked hours (day/week/month), Overtime (day/week/month), Shift vs actual*
  Punch logs           Transaction, Punch times, Paired punch, First in last out, First and last
  See also             Devices (sync status), Unknown PINs
```
`*` = new.

## 10. Implementation plan

| Priority | Item | Effort |
|---|---|---|
| P0 | Monthly grid: scope and filters on the days query (P0-1) | S |
| P1 | App punches labelled "App" (P1-1) | XS |
| P1 | "At work" status and summaries excluding running days from Incomplete (P1-2) | S |
| P1 | Absent report shows "Not in yet" for today (P1-3) | S |
| P1 | Paired punch applies the 60 s duplicate rule; "Raw punches" note on punch reports (P1-4) | S |
| P1 | Leave waiting days on working days only (P1-5) | M |
| P1 | Filters in the PDF header (P1-6) | XS |
| P1 | New categories and order (section 2/9), keeping kind keys | S |
| P1 | Missing punch report | M |
| P2 | Merge worked hours / overtime with a period switch (old kinds as aliases) | M |
| P2 | Payroll attendance summary, punctuality columns (early totals) | M |
| P2 | Summary strip, designation and shift filters, filter chips | M |
| P2 | Shift schedule vs actual | M |
| P2 | Leave report: leavers in range, `dayWhere` on taken | S |
| P2 | PDF row cap | XS |
| P3 | Print CSS, list polish, trend chart, extra index | S-M |

Recommended order: P0, then the P1 fixes (P1-1 to P1-6) as one change, then the regrouping and Missing punch report, then P2.

### Status (18 Nov 2026)

Done: P0-1, P1-1 to P1-6.
- **P0-1:** the grid's days query uses `dayConditions`.
- **P1-1:** WEB punches show as "App".
- **P1-2:** report-only status `AT_WORK`, plus `reportDayStatus` / `REPORT_STATUS`; summaries no longer count running days as Incomplete.
- **P1-3:** the Absent report includes `NOT_IN`, with a Status column.
- **P1-4:** Paired punch drops repeat taps within 60 s; the raw punch reports say they are raw.
- **P1-5:** "Days waiting" counts working days from each person's rule set (`PreviewService.dayCalendar`, `workingDaysIn`).
- **P1-6:** the PDF header lists the branch, department, group and search.

Tests and checks:
- **Tests:** `reports.test.ts` covers `reportDayStatus`, `datesIn` and `workingDaysIn`.
- **Checked against the local database:** Absent today 44 "Not in yet" (was 0); time card today 4 "At work" (were "Incomplete"); department summary today 0 incomplete; filtered PDF header shows "Department: ELV".
- **Not checked with real data:** "Days waiting" (no pending leave exists locally). The grid scope fix is also latent here, because no one has days in two branches.

Also done:
- **New categories.** Attendance, Monthly registers, Summaries and payroll, Hours and overtime, Punch logs, in ranked order.
- **Old category addresses still work.** `OLD_REPORT_GROUP` maps the old category names to the new ones.
- **Clearer names.** "Time card" is now "Punch times"; the hours and overtime reports are named per day / week / month.
- **Most used links** on the reports home.
- **Opening dates.** A report's opening dates come from `defaultRange`: today for day reports, yesterday for Missing punch.
- **Missing punch report** (`missing_punch`): finished days with a check-in and no check-out.
  - Each row has a "Check and fix" button that opens the day check, where HR can add the punch.
  - Checked against the database: 90 rows for 1-18 Nov, the same as a direct count.

P2 done:
- **Payroll attendance report** (`summary_payroll`, under Summaries and payroll): one month per person, finished days only.
  - Payable days = present + half days x 0.5 + leave - unpaid leave + holidays + weekends (`payableDays`).
  - Required time = the working time the shifts asked for; blank when a day in the month was worked out before it was saved.
  - Late and early-out time to deduct counts present days only, so a half or absent day is not charged twice.
  - Checked: no person's payable total differs from that sum, and one person was checked day by day against the database.
- **Early-out days and minutes** added to the Employee, Department and Group summaries. They match the database totals.
- **PDF export capped** at 5,000 rows (`MAX_REPORT_PDF_ROWS`); CSV and XLSX keep 50,000.
  - The truncation messages now give the actual limit.
  - The cut itself was not triggered locally: the largest export had 1,333 rows.

Still open: the summary strip, the merged worked hours/overtime reports, the designation and shift filters, Shift vs actual, Leave report fixes (P2-1), and all P3 items.
