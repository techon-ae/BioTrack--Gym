# Manual testing guide

How to test the whole app by hand in the browser, with the demo data.

## 1. Get ready

1. Start everything: `pnpm dev` (API on port 4000, web on port 3000).
   - If you changed anything in `packages/shared` or `packages/db`, stop the API and start it again.
     The API does not reload those packages by itself.
2. Create the demo company once: `pnpm db:seed:demo`. Then add the demo data: `pnpm demo:seed`.
   - It is safe to run again. It only adds what is missing.
   - It adds:
     - 24 employees (codes `DM-001` to `DM-024`) in 3 branches and 8 departments
     - designations, two groups ("Night Team" and "Field Staff")
     - breaks, time tables, shifts and assignments
     - a holiday, and a "Support team rules" rule set
     - 3 demo machines ("Demo gate - ...") and 3 weeks of punches
     - requests in every state, two logins and a broadcast
3. Open `http://localhost:3000`.
   - Sign in with an email from the table in section 2.
   - The password is always `admin123`.
4. Wait about 30 seconds after seeding. The attendance engine works out the days in the
   background. Daily Attendance fills in by itself.

Tip: use a normal window and a private (incognito) window side by side, so you can be signed in as
two people at once.

## 2. The logins

| Login | Role | What they should see |
|---|---|---|
| `admin@mphasis.com` | Company Admin | Everything, in every branch |
| `hradmin@mphasis.com` | HR Admin | People, shifts, attendance and requests in all branches |
| `branchadmin@mphasis.com` | Branch Admin | Only Abu Dhabi Hub |
| `manager@mphasis.com` | Manager (Sarah, Technology & Operations) | Only their own department |
| `sneha.lead@demo.local` | Manager (Sneha, Customer Support) | Only Customer Support |
| `employee@mphasis.com` | Employee (John) | Only their own records (self-service pages) |
| `rahul@demo.local` | Employee (Rahul Verma, DM-010) | Only his own records |

## 3. Page by page

For each page: do the steps, then check the "Expect" line. Write down anything that is different.

### Organization: Branches, Departments, Designations (as `admin`)

1. Open **Branches**. You see 3 branches with their employee counts.
2. Open **Departments**. You see 8 departments. Each one shows its branch.
3. Open **Designations**. You see Software Engineer, Team Lead, Accountant and more.
4. Add a department called "Test Dept" in Bangalore HQ.
   - Expect: it appears in the list.
   - Adding the same name again in the same branch is refused with a clear message.
5. Sign in as `branchadmin`.
   - Expect: only Abu Dhabi Hub and its departments. There is no button to add a branch.

### Employees, Groups, Biometric PINs (as `admin`)

1. Open **Employees**. Search "DM-01". You see Rahul, Ananya, Vikram and others.
2. Click **Register employee**. Fill in code `DM-099`, PIN `3999`, a name, branch, department.
   - Expect: saved, and the new person is in the list.
3. Try registering again with PIN `3001`.
   - Expect: refused, because Aisha already has that PIN.
4. Open **Employee Groups**. "Night Team" has 4 people and "Field Staff" has 3.
5. Open **Biometric PINs**. Find Rahul (PIN 3010). Change it to 3110.
   - Expect: saved. His old punches still belong to him.
6. Sign in as `manager`.
   - Expect: **Department Staff** shows only Technology & Operations people.

### Machines (Devices) and Broadcasts (as `admin`)

1. Open **Devices**. Find "Demo gate - Abu Dhabi Hub", "Demo gate - Bangalore HQ" and "Demo gate - techon innovations calicut".
2. Expect: each shows a recent "last seen" time, because the demo punches came through it.
3. Open **Broadcasts**. You see "Welcome to the new attendance system".
4. Sign in as `branchadmin`.
   - Expect: only Abu Dhabi machines.

### Shifts (as `admin`)

The page has 5 steps across the top. The track fills in as steps get done. Steps 1 to 4 get a tick
once they have at least one item (Assignments shows how many). Preview has a calendar icon instead,
because it is only for checking, and says "Ready to check" once there are assignments.

1. **Breaks**: lunch, Tea break and Night meal.
   - Click **Add break**: "Coffee", 11:00 to 11:15.
   - Expect: the dialog says "Lasts 15 min" and the break is saved.
   - Try an end time before the start time.
   - Expect: a red message, and Save does nothing.
2. **Time tables**: General 9 to 6, Morning 7 to 3, Night 10 to 6.
   - Click **Add time table**. Set 22:00 to 07:00.
   - Expect: "Night work: ends the next day".
   - Pick breaks. Expect: the At work / Breaks / Worked summary changes as you pick.
   - Expect: a break outside the hours cannot be picked, and the reason is written under the list.
3. **Shifts**: General Mon to Fri, Support Mon to Sat, Night Sun to Thu.
   - Click **Add shift**. Expect: Mon to Fri is already chosen. Try the "Every day" quick choice.
   - Switch to "Weeks of the month" and pick week 1 and 3.
4. **Assignments**: each department has a shift, Night Team has the night shift, and Akhil has his
   own shift.
   - Search "Night". Expect: only the Night Team row.
   - Open **Check a day**. Pick Akhil Krishnan and today.
   - Expect: "Support Mon to Sat, assigned by employee". The employee assignment wins over his department.
5. **Preview**: it opens on this week, for the branch picked in the header.
   - Expect: people grouped by department, with "Scheduled to work" under each date.
   - Expect: each day shows its hours first, then the shift name. Weekends say "Weekend", holidays
     say "Holiday", and a working day without a shift says "No shift" in amber.
   - Expect: the line above the calendar counts the people, and says in amber how many have no
     shift on a working day (or two shifts that clash). If nobody does, it says so in green.
   - Click **Needs attention**. Expect: only the people with a problem. Click it again to see everyone.
   - Click an amber "No shift" day. Expect: a small popup that explains it, with **Open Assignments**.
   - Click any shift day. Expect: the hours, how long they are, where the shift comes from
     (department, group or personal assignment) and the rule set.
   - Click a department name. Expect: its people fold away. Click again to show them.
   - Use the arrows and **This week** to move between weeks. Type part of a name or code in the
     search box to find people.
   - Switch to **Month**. Expect: one letter per shift (the key above the calendar explains each
     one), "Off" for weekends and "Hol" for holidays.
   - Keyboard: press Tab to reach the calendar, then the arrow keys to move between days, Enter to
     open a day and Escape to close it.
   - On a phone: the page does not scroll sideways; only the calendar does, and names stay in view.

### Rules & Holidays (as `admin`)

1. Open **Rules & Holidays**. The Global rule set has the holiday "Demo company holiday".
2. Open "Support team rules". It has a 10 minute late grace, and the same holiday.
   - Holidays are not copied from Global. A department rule set needs its own holidays.
3. Sign in as `branchadmin`.
   - Expect: you can read the rules, but there are no edit buttons.

### Daily Attendance (as `admin`)

1. Open **Daily Attendance** and pick "Last 30 days".
   - Expect: a mix of Present, Half day, Absent, Incomplete (no check-out), Holiday, Weekend and Leave.
   - Expect: a green **Live** dot next to the title.
2. Click a status in the overview, for example Half day.
   - Expect: the list shows only those days.
3. Click a row (for example Arjun Nair). The day check opens.
   - Expect: the timeline, the punches, and the steps that explain the result.
4. Holiday check: filter to the "Demo company holiday" date.
   - Expect: everyone is Holiday, including Customer Support (because their rule set has the holiday too).
5. Sign in as `manager`.
   - Expect: only Technology & Operations people.
   - Expect: their own days are under **My Attendance**.
6. Sign in as `branchadmin`.
   - Expect: only Abu Dhabi Hub people.
7. Sign in as `rahul`.
   - Expect: **My Attendance** shows only Rahul, month by month.

### Live updates (two windows)

1. Window A: `admin` on **Daily Attendance**, last 30 days, search "Arjun".
2. Window B: `supportlead` on **Requests**. Approve Arjun's manual punch ("Forgot to check out").
3. Expect: within 1 to 2 seconds, Arjun's day in window A changes, without reloading the page.
4. Turn off the API for a moment.
   - Expect: window A shows "Updates every minute".
   - Start the API again. Expect: it goes back to "Live".

### Requests (Approvals)

As `supportlead`:

1. Open **Requests**. Expect: Arjun's manual punch and Karan's leave are waiting.
2. Approve the manual punch. Reject the leave with a note.
   - Expect: both move out of "Pending".
3. Create a request for yourself under **My Requests**, then try to approve it in **Requests**.
   - Expect: refused with a message. Nobody decides their own request.

As `admin`:

4. You see all requests, including Rahul's overtime and Khalid's leave.
5. Revoke the approved training for Sreya.
   - Expect: it shows as Revoked.

As `rahul`:

6. Open **My Requests** and ask for a leave tomorrow.
   - Expect: it is Pending (never auto-approved).

### Recalculate (admin repair tool)

1. On **Daily Attendance**, open the "..." menu, then **Recalculate a date range**.
2. Pick "Last 7 days" and "Everyone I can see".
   - Expect: a progress bar, then "Done".
3. Pick a range of 90 days for everyone.
   - Expect: an "are you sure?" step first (more than 1,000 days).
4. Settings, then **Activity log**.
   - Expect: a line for each recalculation you ran.

### Roles and permissions (as `admin`)

1. Open **Settings**, then **Roles and permissions**.
2. Pick **Employee**.
   - Expect: locked, with a message to use a custom role instead.
3. Pick **Department Manager**. Turn off "Daily attendance: read". Save.
4. In the other window (already signed in as `manager`), switch tabs and come back. You can also
   wait 2 minutes.
   - Expect: "Daily Attendance" disappears from the menu without signing out.
5. Turn it back on.
6. Add a custom role "Registrar" with only Employees read and create. Give it to a test account.
   - Expect: that account can register an employee, and the branch, department and designation
     lists in the form are filled.

## 4. Things to report

When something is wrong, write down:

- which login you used
- which page, and what you clicked
- what you expected, and what happened
- a screenshot, if you can

## 5. Start the demo data again

The demo data is real data in your local database. Running `pnpm demo:seed` again only fills in
what is missing.

To start from an empty database, follow these steps in order. Step 1 deletes all local data,
including anything you added by hand.

1. `docker compose down -v` (stops Postgres and deletes its data volume)
2. `pnpm start:fresh` (creates the database, tables, seed logins and security rules, then starts the app)
3. `pnpm demo:seed`
