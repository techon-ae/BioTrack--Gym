/**
 * Title and one-line description for every page in the portal, written for the person
 * using it (what they can do here), not for how the system is built.
 */
export interface PageCopy {
  title: string;
  description: string;
}

interface PageCopyContext {
  /** Plain Employee login: pages are about their own records. */
  employeePortal: boolean;
  /** May see everyone's punches (otherwise only their own). */
  canReadPunches: boolean;
  isManager: boolean;
  /** "all branches" or the branch picked in the header. */
  branchLabel: string;
}

/** Same label as the sidebar, so the menu item and the page title always match. */
export function punchesLabel({ canReadPunches, isManager }: Pick<PageCopyContext, "canReadPunches" | "isManager">) {
  if (!canReadPunches) return "My Punches";
  return isManager ? "Team Punches" : "Live Punches";
}

export function pageCopy(tab: string, ctx: PageCopyContext): PageCopy {
  switch (tab) {
    case "punches":
      return {
        title: punchesLabel(ctx),
        description: ctx.canReadPunches
          ? "Every clock-in and clock-out from your devices, newest first."
          : "Your own clock-ins and clock-outs, newest first.",
      };
    case "branches":
      return {
        title: "Branches",
        description: "Your company's locations. Each new branch gets its own Branch Admin login.",
      };
    case "departments":
      return { title: "Departments", description: "Teams inside each branch and who leads them." };
    case "designations":
      return { title: "Designations", description: "Job titles, and the branches and departments that use them." };
    case "employees":
      return {
        title: ctx.isManager ? "Department Staff" : "Employees",
        description: "Everyone on your payroll. Register, transfer or end employment here.",
      };
    case "groups":
      return {
        title: "Employee Groups",
        description: "Named lists of people from any department, used to give shifts and rules to many at once.",
      };
    case "devices":
      return { title: "Devices", description: "Your biometric terminals, where they are and whether they are online." };
    case "workbench":
      return { title: "Workbench", description: "What to set up, in order, and where the daily work happens. Click a step to open it." };
    case "shifts":
      return ctx.employeePortal
        ? { title: "My Shifts", description: "Which shift you work on each day, with weekends and holidays." }
        : {
            title: "Shifts",
            description: "Breaks, timetables, shifts, who works them, and the resulting calendar.",
          };
    case "my-attendance":
      return { title: "My Attendance", description: "Your days, hours worked and late arrivals, month by month." };
    case "daily":
      return ctx.employeePortal
        ? { title: "My Attendance", description: "Your days, hours worked and late arrivals, month by month." }
        : {
            title: "Daily Attendance",
            description: "Who was present, late or absent each day, worked out from punches, shifts, rules and approved requests.",
          };
    case "pins":
      return {
        title: "User IDs on machines",
        description: "The User ID each person is known by on the machines.",
      };
    case "leave":
      return {
        title: "Employee Leave",
        description: "Sick, casual, annual and other leave. Approved leave days count as leave in attendance.",
      };
    case "holidays":
      return {
        title: "Holidays",
        description: "Days off for everyone, or for chosen departments, groups or employees. They count as holidays in attendance, not as absent days.",
      };
    case "rules":
      return {
        title: "Rules",
        description: "Weekends, overtime and missing check-out.",
      };
    case "alerts":
      return {
        title: "Alerts",
        description: "Set when someone is warned (late, early leave and absence limits), and see the emails that were sent to the head of department and HR.",
      };
    case "reports":
      return {
        title: "Reports",
        description: "Punches, hours, overtime, leave and attendance totals, worked out from what is already saved. Download any report as Excel or CSV.",
      };
    case "my-payslips":
      return { title: "My Payslips", description: "Your payslip for each month your company has finalised." };
    case "payroll":
      return { title: "Payroll", description: "Salaries, how people are paid and which formulas apply to them." };
    case "manual-logs":
      return { title: "Manual Log", description: "Missed punches added by hand. Approve or reject what is waiting." };
    case "shift-change":
      return { title: "Shift change", description: "Requests to work another shift for some days." };
    case "overtime":
      return { title: "Overtime", description: "Overtime requests. Approve or reject what is waiting." };
    case "training":
      return { title: "Training", description: "Training requests. Approve or reject what is waiting." };
    case "requests":
      return {
        title: "Requests",
        description: "Missed punches, leave, overtime, training and shift changes. Approve or reject what is waiting.",
      };
    case "settings":
      return { title: "Settings", description: "Accounts, roles, attendance rules and company details in one place." };
    case "users":
      return { title: "Accounts", description: "Create logins, give roles and choose whose data each person can see." };
    case "permissions":
      return { title: "Roles and permissions", description: "Decide what each role can do. Add your own roles." };
    case "audit":
      return { title: "Activity log", description: "Who signed in, changed a role or approved a request, and when." };
    case "profile":
      return { title: "My profile", description: "Your password and two-step sign-in." };
    case "company":
      return { title: "Company", description: "Name, contact details and logo of your company." };
    case "display":
      return { title: "Display", description: "How times are shown to you: 12-hour or 24-hour." };
    case "my-requests":
      return {
        title: "My Requests",
        description: "Ask for a missed punch, leave, overtime, training or a shift change, and see what happened to it.",
      };
    default:
      return ctx.employeePortal
        ? { title: "My Dashboard", description: "Your attendance, shifts and punches at a glance." }
        : { title: "Dashboard", description: `Today's attendance for ${ctx.branchLabel}.` };
  }
}
