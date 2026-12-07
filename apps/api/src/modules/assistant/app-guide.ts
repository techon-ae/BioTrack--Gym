import { Role, hasPermission } from "@biometric/shared";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { isPortal } from "./tools/tool";

// How to do things in the web app, so "how do I ..." is answered with real menu and button names.
// The names are copied from apps/web: change a line here when a screen changes.

interface Task {
  title: string;
  steps: string;
  /** The right needed to do it; a task without one is open to everyone signed in. */
  needs?: [Parameters<typeof hasPermission>[1], Parameters<typeof hasPermission>[2]];
  /** Only a Company Admin may do it, or only someone linked to an employee record. */
  only?: "admin" | "employee";
  /** Part of the phone app: left out entirely for a company that does not have it. */
  app?: boolean;
  /** Where it is done: the app can offer a button to this address. */
  page?: Page;
}

export interface Page {
  to: string;
  title: string;
}

const page = (to: string, title: string): Page => ({ to, title });

const STAFF_TASKS: Task[] = [
  {
    title: "Set up work hours (the order to follow)",
    steps:
      "Menu: Setup > Schedules and rules > Shifts. The page has tabs in this order: Breaks (optional), Timetable (the hours), Shifts (which days use which timetable), Assign shift (who works it), Calendar (check the result).",
  },
  {
    title: "Add a break",
    needs: ["break_policies", "create"],
    page: page("shifts/breaks", "Breaks"),
    steps: "Shifts > Breaks tab > Add break > fill in Name, Starts and Ends > Add break.",
  },
  {
    title: "Add a timetable (work hours)",
    needs: ["timetables", "create"],
    page: page("shifts/timetable", "Timetable"),
    steps:
      "Shifts > Timetable tab > Add timetable > choose Fixed hours or Flexible hours, fill in Name, Starts and Ends, pick Breaks if any, check the Punch limits > Add timetable. Turn on 'Ends the next day' for night work.",
  },
  {
    title: "Create a new shift",
    needs: ["shifts", "create"],
    page: page("shifts/shifts", "Shifts"),
    steps:
      "A timetable must exist first. Shifts > Shifts tab > Add shift > enter Name > under Plan by choose Week, Month or Rotating days > pick a Timetable in the list, then click the days that work it (or use Quick fill, such as Mon to Fri; empty days are days off) > Add shift. Then assign it to people.",
  },
  {
    title: "Assign a shift to people",
    needs: ["shift_assignments", "create"],
    page: page("shifts/assign", "Assign shift"),
    steps:
      "Shifts > Assign shift tab > Assign shift > choose the Shift, then under Who works it choose Departments, Groups or Employees, set First day (today or later) and optionally Last day > Assign shift. For a short change turn on Temporary shift (needs a Last day). Many people at once: Import from Excel.",
  },
  {
    title: "Add an employee",
    needs: ["employees", "create"],
    page: page("employees", "Employees"),
    steps:
      "Menu: People and devices > Workforce > Employees > Register employee (top bar) > fill in First Name, User ID, Branch and Department > Register employee. Many at once: Import from Excel.",
  },
  {
    title: "Edit, transfer or end an employee",
    needs: ["employees", "update"],
    page: page("employees", "Employees"),
    steps: "Workforce > Employees > the row menu of the person (or open the person) > Edit details, Transfer, End employment or Reactivate.",
  },
  {
    title: "Add a branch, department or designation",
    needs: ["branches", "create"],
    page: page("branches", "Branches"),
    steps: "Menu: Setup > Organization > Branches > Add branch (also creates that branch's admin login: Admin Email and Admin Password).",
  },
  {
    title: "Add a department",
    needs: ["departments", "create"],
    page: page("departments", "Departments"),
    steps: "Setup > Organization > Departments > Add department > name and branch > Add department.",
  },
  {
    title: "Add a designation (job title)",
    needs: ["designations", "create"],
    page: page("designations", "Designations"),
    steps: "Setup > Organization > Designations > Add designation.",
  },
  {
    title: "Add a terminal (device)",
    needs: ["devices", "create"],
    page: page("devices", "Devices"),
    steps:
      "Menu: People and devices > Devices > Add device > enter Device Name, Serial Number, Branch and Terminal brand, fill in the connection fields shown > Add device. Set 'Sync data from this device' to Do not sync if nothing should be brought in from it.",
  },
  {
    title: "Add a missed punch",
    needs: ["manual_logs", "update"],
    page: page("punches", "Punches"),
    steps:
      "Menu: Daily operation > Overview > Punches > Add punch (top bar) > choose the employee, date and time, punch and a reason > Add punch. Also 'Add missing punch' when a day is opened in Daily Attendance.",
  },
  {
    title: "Choose who can punch from the phone app, and where from",
    app: true,
    needs: ["policy_rules", "update"],
    page: page("rules", "Rules"),
    steps:
      "Setup > Schedules and rules > Rules > open a rule set > App punching > Off, Only at their branch or Anywhere > Save changes. For a few people use a personal rule set.",
  },
  {
    title: "Set a branch's punching area for the phone app",
    app: true,
    needs: ["branches", "update"],
    page: page("branches", "Branches"),
    steps: "Setup > Organization > Branches > the row menu > Set punching area (or Edit punching area) > click the map on the building > choose the Radius > Save area. For more allowed places use Add place under Other punch places, then Set on map.",
  },
  {
    title: "Make a remark compulsory on app punches",
    app: true,
    only: "admin",
    page: page("settings", "Settings"),
    steps: "Settings (bottom of the menu) > Overview > Phone app > Remark on every app punch.",
  },
  {
    title: "Switch on the face check for app punches",
    app: true,
    only: "admin",
    page: page("settings", "Settings"),
    steps: "Settings (bottom of the menu) > Overview > Phone app > Face check for app punches. Each person needs a photo on their employee record.",
  },
  {
    title: "See on a map where people punched from the phone app",
    app: true,
    needs: ["punches", "read"],
    page: page("punches", "Punches"),
    steps: "Daily operation > Overview > Punches > Map > pick the day, then click a person or a pin. In the List view, the location link beside App opens one punch.",
  },
  {
    title: "See why a day got its result",
    needs: ["daily_attendance", "read"],
    page: page("daily", "Daily Attendance"),
    steps: "Attendance > Daily Attendance > open the day. Clicking the Attendance heading shows the Workbench, with the setup and daily steps.",
  },
  {
    title: "Recalculate attendance",
    needs: ["daily_attendance", "update"],
    page: page("daily", "Daily Attendance"),
    steps: "Normally not needed. Daily Attendance > More actions (the button with dots) > Recalculate a date range.",
  },
  {
    title: "Add leave for staff",
    needs: ["leave_requests", "create"],
    page: page("leave", "Employee Leave"),
    steps: "Menu: Daily operation > Approvals > Employee Leave > Requests > Add leave > employees, Leave type, First day, Last day > Add.",
  },
  {
    title: "Approve or reject requests",
    steps:
      "Approvals has one page per kind: Manual Log, Employee Leave, Overtime, Training, Shift change. Open the page, find the waiting request and choose Approve or Reject. Approved ones can be revoked.",
  },
  {
    title: "Leave allowances and balances",
    needs: ["leave_requests", "update"],
    page: page("leave", "Employee Leave"),
    steps: "Approvals > Employee Leave > Balances tab > Leave allowances sets days per year; Adjust on a person adds or takes away days.",
  },
  {
    title: "Change rules (weekends, overtime, late and early limits)",
    needs: ["policy_rules", "update"],
    page: page("rules", "Rules"),
    steps:
      "Setup > Schedules and rules > Rules > tabs Global, Department, Group, Personal. Open a rule set, change it and press Save changes. For different rules use Add department rule set (or group, or personal).",
  },
  {
    title: "Add a holiday",
    needs: ["policy_rules", "create"],
    page: page("holidays", "Holidays"),
    steps: "Setup > Schedules and rules > Holidays > Add holiday > Holiday name, From, To, Applies to > Add holiday.",
  },
  {
    title: "Run and download a report",
    needs: ["reports", "read"],
    page: page("reports", "Reports"),
    steps: "Menu: Daily operation > Reports > pick a report, set the dates and filters > Export > PDF, Excel or CSV.",
  },
  {
    title: "Payroll (salaries and pay)",
    needs: ["payroll", "read"],
    page: page("payroll", "Payroll"),
    steps:
      "Menu: Daily operation > Payroll. On the Salaries tab, on a person's row, Salary adds a basic monthly salary from a date and Payment sets bank transfer, cash or cheque. On the Formulas tab, Add formula saves a named formula (overtime; late, early or absence; leave; fixed increase; fixed deduction) built from variables such as basic_salary and ot1_hours; changing formulas needs access to the whole company. To give people formulas, use Formulas on a person's row of the Salaries tab, or Set formulas for many (this replaces what they had). To work pay out, on the Monthly pay tab choose a month that is over and press Calculate. Open the month to check each person (a row shows how it was worked out), then Finalise to lock it; only the Company Admin can Reopen a finalised month. Calculating and finalising need access to the whole company. On the One-off pay tab, add extras, salary advances, reimbursements (with receipts) and loans for a month. On the Reports tab, choose Salary structure, Increases, Deductions, Salary details or Attendance inputs and the months, then Export > PDF, Excel or CSV; reports show finalised months only. To download a payslip, open a finalised month on the Monthly pay tab, click a person and press Download payslip. The month's attendance totals for pay are in Reports > Payroll attendance.",
  },
  {
    title: "Add a sign-in account",
    needs: ["users", "create"],
    page: page("users", "Accounts"),
    steps: "Settings (bottom of the menu) > Accounts > Add account > Email, Initial Password, Role and data access > Add account.",
  },
  {
    title: "Change a role, reset a password, turn off someone's two-step sign-in",
    needs: ["users", "update"],
    page: page("users", "Accounts"),
    steps: "Settings > Accounts > the row menu of the account > Change role (Company Admin only), Reset password or Turn off two-step sign-in.",
  },
  {
    title: "Roles and permissions",
    only: "admin",
    page: page("permissions", "Roles and permissions"),
    steps: "Settings > Roles and permissions. Use Add role for a custom role.",
  },
  {
    title: "Company name, address and logo",
    only: "admin",
    page: page("company", "Company profile"),
    steps: "Settings > Company profile.",
  },
  {
    title: "Ask for own leave, overtime, manual punch or shift change",
    only: "employee",
    page: page("my-requests", "My Requests"),
    steps: "Approvals > My Requests > choose the kind > Request leave (or the matching button) > Send for approval.",
  },
  {
    title: "Download own payslip",
    only: "employee",
    page: page("my-payslips", "My Payslips"),
    steps: "Menu: Payroll > My Payslips > Download PDF next to the month. A month appears once the company finalises its pay.",
  },
];

/** The self-service menu of a plain Employee login. */
const PORTAL_TASKS: Task[] = [
  { title: "See own punches", steps: "Menu: My Punches.", page: page("punches", "My Punches") },
  { title: "See own attendance", steps: "Menu: Attendance > My Attendance.", page: page("daily", "My Attendance") },
  { title: "See own shifts", steps: "Menu: Attendance > My Shifts.", page: page("shifts", "My Shifts") },
  {
    title: "Ask for leave, overtime, a manual punch or a shift change",
    only: "employee",
    page: page("my-requests", "My Requests"),
    steps: "Menu: Requests > My Requests > choose the kind > Request leave (or the matching button) > Send for approval.",
  },
  {
    title: "Download own payslip",
    only: "employee",
    page: page("my-payslips", "My Payslips"),
    steps: "Menu: Pay > My Payslips > Download PDF next to the month. A month appears once the company finalises its pay.",
  },
];

const FOR_EVERYONE: Task[] = [
  {
    title: "Change password or two-step sign-in",
    page: page("profile", "My profile"),
    steps: "Your name at the bottom of the menu > My profile > Change password, or Two-step sign-in > Turn on.",
  },
];

/** This person's tasks, split into those they may do and those they may not. */
function tasksFor(user: UserResponseDto): { open: Task[]; closed: Task[] } {
  const isAdmin = user.role === Role.COMPANY_ADMIN;
  const may = (task: Task) => {
    if (task.only === "admin") return isAdmin;
    if (task.only === "employee") return Boolean(user.employeeId);
    return !task.needs || isAdmin || hasPermission(user.permissions?.modules, ...task.needs);
  };
  const tasks = [...(isPortal(user) ? PORTAL_TASKS : STAFF_TASKS), ...FOR_EVERYONE].filter((t) => !t.app || user.mobileApp);
  return { open: tasks.filter(may), closed: tasks.filter((t) => !may(t)) };
}

/** The guide for this person: how to do what they may do, and what they may not. */
export function appGuide(user: UserResponseDto): string {
  const { open, closed } = tasksFor(user);
  const lines = open.map((t) => `- ${t.title}${t.page ? ` [page: ${t.page.to}]` : ""}: ${t.steps}`);
  if (closed.length) lines.push(`This person has no right to: ${closed.map((t) => t.title).join("; ")}.`);
  return lines.join("\n");
}

/** The page at this address, when this person has something to do there. */
export function guidePage(user: UserResponseDto, to: string): Page | undefined {
  return tasksFor(user).open.find((t) => t.page?.to === to)?.page;
}
