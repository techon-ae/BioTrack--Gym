import { Role } from "./enums.js";

/** The four independent rights a role can hold on every module. */
export const CRUD_ACTIONS = ["create", "read", "update", "delete"] as const;
export type CrudAction = (typeof CRUD_ACTIONS)[number];
export type ActionFlags = Record<CrudAction, boolean>;

export interface PermissionModuleDef {
  key: string;
  label: string;
  description: string;
  /** Visual grouping only. An area never carries a permission of its own. */
  area: string;
  /** false = stored and shown in the UI, but no API route checks it yet. */
  enforced: boolean;
  /** Plain-language hint per action, shown in the permissions dropdown. */
  hints: Record<CrudAction, string>;
}

/**
 * Every module is independent: branches, departments and designations are three
 * modules, each with its own Create / Read / Update / Delete.
 */
export const PERMISSION_MODULES = [
  {
    key: "branches",
    label: "Branches",
    description: "Company branch sites and their time zones.",
    area: "Organization",
    enforced: true,
    hints: {
      read: "See the branch list",
      create: "Add new branches",
      update: "Edit or deactivate branches",
      delete: "Remove branches",
    },
  },
  {
    key: "departments",
    label: "Departments",
    description: "Departments inside each branch.",
    area: "Organization",
    enforced: true,
    hints: {
      read: "See the department list",
      create: "Add new departments",
      update: "Edit or deactivate departments",
      delete: "Remove departments",
    },
  },
  {
    key: "designations",
    label: "Designations",
    description: "Job titles linked to branches and departments.",
    area: "Organization",
    enforced: true,
    hints: {
      read: "See the designation list",
      create: "Add new job titles",
      update: "Edit or deactivate job titles",
      delete: "Remove job titles",
    },
  },
  {
    key: "employees",
    label: "Employee Directory",
    description: "Staff records, transfers and terminations.",
    area: "Workforce",
    enforced: true,
    hints: {
      read: "See employee profiles",
      create: "Register new employees",
      update: "Edit, transfer or terminate employees",
      delete: "Delete employee records",
    },
  },
  {
    key: "employee_groups",
    label: "Employee Groups",
    description: "Reusable employee lists used for schedules.",
    area: "Workforce",
    enforced: true,
    hints: {
      read: "See groups and members",
      create: "Create groups",
      update: "Rename groups and change members",
      delete: "Delete groups",
    },
  },
  {
    key: "biometric_pins",
    label: "User IDs on machines",
    description: "The User ID each employee is known by on the machines, and whether the machines have them.",
    area: "Workforce",
    enforced: true,
    hints: {
      read: "See User IDs, unknown IDs and machine status",
      create: "Not used (a User ID is given when an employee is added)",
      update: "Give an unknown ID to someone",
      delete: "Not used (a User ID is freed when someone leaves)",
    },
  },
  {
    key: "devices",
    label: "Devices",
    description: "Biometric terminals and their connection secrets.",
    area: "Devices",
    enforced: true,
    hints: {
      read: "See devices and their status",
      create: "Register new devices",
      update: "Edit devices and rotate secrets",
      delete: "Delete devices without punches",
    },
  },
  {
    key: "broadcasts",
    label: "Terminal Broadcasts",
    description: "Messages shown on terminal screens.",
    area: "Devices",
    enforced: true,
    hints: {
      read: "See sent broadcasts",
      create: "Send new broadcasts",
      update: "Edit broadcasts",
      delete: "Delete broadcasts",
    },
  },
  {
    key: "shifts",
    label: "Shifts",
    description: "Work shifts and their grace rules.",
    area: "Time & Attendance",
    enforced: true,
    hints: {
      read: "See shifts",
      create: "Create shifts",
      update: "Edit shifts",
      delete: "Delete shifts",
    },
  },
  {
    key: "break_policies",
    label: "Break Policies",
    description: "Break intervals that shifts can use.",
    area: "Time & Attendance",
    enforced: true,
    hints: {
      read: "See break policies",
      create: "Create break policies",
      update: "Edit break policies",
      delete: "Delete break policies",
    },
  },
  {
    key: "timetables",
    label: "Timetables",
    description: "Weekly and monthly shift timetables.",
    area: "Time & Attendance",
    enforced: true,
    hints: {
      read: "See timetables",
      create: "Create timetables",
      update: "Edit timetables",
      delete: "Delete timetables",
    },
  },
  {
    key: "shift_assignments",
    label: "Shift Assignments",
    description: "Who works which shift, and the schedule preview.",
    area: "Time & Attendance",
    enforced: true,
    hints: {
      read: "See assignments and the preview",
      create: "Assign shifts to people or groups",
      update: "Change assignments",
      delete: "Remove assignments",
    },
  },
  {
    key: "daily_attendance",
    label: "Daily Attendance",
    description: "Each person's worked-out day: present, late, absent, hours and overtime.",
    area: "Time & Attendance",
    enforced: true,
    hints: {
      read: "See daily attendance and how each day was worked out",
      create: "Not used (days are worked out from punches)",
      update: "Recalculate days",
      delete: "Not used (days are never deleted by hand)",
    },
  },
  {
    key: "punches",
    label: "Punch Log",
    description: "Raw punches collected from devices.",
    area: "Time & Attendance",
    enforced: true,
    hints: {
      read: "See the punch log",
      create: "Add manual punches",
      update: "Correct punches",
      delete: "Delete punches",
    },
  },
  {
    key: "manual_logs",
    label: "Manual Logs",
    description: "Missed-punch requests: an approved one adds a manual punch.",
    area: "Requests",
    enforced: true,
    hints: {
      read: "See manual log requests",
      create: "Add manual logs for staff",
      update: "Approve or reject manual logs",
      delete: "Revoke approved manual logs",
    },
  },
  {
    key: "leave_requests",
    label: "Leave Requests",
    description: "Employee leave requests and approvals.",
    area: "Requests",
    enforced: true,
    hints: {
      read: "See leave requests",
      create: "Add leave for staff",
      update: "Approve or reject leave",
      delete: "Revoke approved leave",
    },
  },
  {
    key: "overtime_requests",
    label: "Overtime Requests",
    description: "Overtime claims and approvals.",
    area: "Requests",
    enforced: true,
    hints: {
      read: "See overtime claims",
      create: "Add overtime for staff",
      update: "Approve or reject overtime",
      delete: "Revoke approved overtime",
    },
  },
  {
    key: "training_requests",
    label: "Training Requests",
    description: "Time spent on training and its approval.",
    area: "Requests",
    enforced: true,
    hints: {
      read: "See training requests",
      create: "Add training for staff",
      update: "Approve or reject training",
      delete: "Revoke approved training",
    },
  },
  {
    key: "shift_change_requests",
    label: "Shift Change Requests",
    description: "Asking to work another shift for some days, and its approval.",
    area: "Requests",
    enforced: true,
    hints: {
      read: "See shift change requests",
      create: "Ask a shift change for staff",
      update: "Approve or reject shift changes",
      delete: "Revoke an approved shift change",
    },
  },
  {
    key: "reports",
    label: "Reports & Export",
    description: "Attendance reports and CSV export (opens in Excel).",
    area: "Requests",
    enforced: true,
    hints: {
      read: "View and export reports",
      create: "Create saved reports",
      update: "Edit saved reports",
      delete: "Delete saved reports",
    },
  },
  {
    key: "payroll",
    label: "Payroll",
    description: "Salaries and pay. Only the Company Admin has it until another role is given it.",
    area: "Payroll",
    // No payroll route exists yet; the salary routes must check it when they are added.
    enforced: false,
    hints: {
      read: "See salaries and payroll",
      create: "Add salaries and payroll entries",
      update: "Change and finalize payroll",
      delete: "Remove payroll entries",
    },
  },
  {
    key: "users",
    label: "User Accounts",
    description: "Portal logins. Role rules for who may create which role still apply.",
    area: "Settings",
    enforced: true,
    hints: {
      read: "See portal accounts",
      create: "Create portal accounts",
      update: "Activate or deactivate accounts",
      delete: "Delete accounts",
    },
  },
  {
    key: "policy_rules",
    label: "Rules and holidays",
    description: "Global, department and group rule sets: holidays, weekends, overtime, late and early rules, alerts.",
    area: "Settings",
    enforced: true,
    hints: {
      read: "See rule sets and holidays",
      create: "Add department and group rule sets",
      update: "Change rule settings and holidays",
      delete: "Switch rule sets on or off",
    },
  },
  {
    key: "audit_logs",
    label: "Security Audit Logs",
    description: "Login and administrative activity history.",
    area: "Settings",
    enforced: true,
    hints: {
      read: "See audit logs",
      create: "Write audit entries",
      update: "Edit audit entries",
      delete: "Delete audit entries",
    },
  },
] as const satisfies readonly PermissionModuleDef[];

export type ModuleKey = (typeof PERMISSION_MODULES)[number]["key"];
export type ModulePermissions = Record<ModuleKey, ActionFlags>;

export const MODULE_KEYS: readonly ModuleKey[] = PERMISSION_MODULES.map((m) => m.key);

/**
 * Who may load the branch, department and designation lists. Their own module opens the
 * page; the others only need them as pickers (the register and transfer forms, the device
 * form, account access, the header branch picker), so a role allowed to work on employees,
 * devices or accounts is never stuck with empty choices. Data access still limits the lists.
 */
export const STRUCTURE_LIST_READERS = {
  branches: ["branches", "employees", "devices", "users"],
  departments: ["departments", "employees", "users"],
  designations: ["designations", "employees"],
} as const satisfies Record<"branches" | "departments" | "designations", readonly ModuleKey[]>;

export const noAccess = (): ActionFlags => ({ create: false, read: false, update: false, delete: false });
export const readOnly = (): ActionFlags => ({ create: false, read: true, update: false, delete: false });
export const fullAccess = (): ActionFlags => ({ create: true, read: true, update: true, delete: true });

/** Create, update and delete all need read, so ticking any of them turns read on. */
export function normalizeActionFlags(flags?: Partial<ActionFlags> | null): ActionFlags {
  const create = flags?.create === true;
  const update = flags?.update === true;
  const del = flags?.delete === true;
  return { create, update, delete: del, read: flags?.read === true || create || update || del };
}

/**
 * Builds a full permission map. Unknown modules are ignored, missing modules take
 * the fallback (or no access).
 */
export function normalizeModulePermissions(
  input?: Partial<Record<string, Partial<ActionFlags>>> | null,
  fallback?: ModulePermissions,
): ModulePermissions {
  const result = {} as ModulePermissions;
  for (const key of MODULE_KEYS) {
    const given = input?.[key];
    result[key] = given ? normalizeActionFlags(given) : fallback ? { ...fallback[key] } : noAccess();
  }
  return result;
}

export function hasPermission(
  modules: Partial<ModulePermissions> | undefined | null,
  module: ModuleKey,
  action: CrudAction,
): boolean {
  return modules?.[module]?.[action] === true;
}

/** Short label for a dropdown trigger, for example "View only" or "Read, Create". */
export function summarizeAccess(flags: ActionFlags): string {
  const { create, read, update, delete: del } = flags;
  if (create && read && update && del) return "Full access";
  if (!read) return "No access";
  if (!create && !update && !del) return "View only";
  const parts = ["Read"];
  if (create) parts.push("Create");
  if (update) parts.push("Update");
  if (del) parts.push("Delete");
  return parts.join(", ");
}

type Overrides = Partial<Record<ModuleKey, ActionFlags>>;

function buildRole(overrides: Overrides, base: () => ActionFlags = noAccess): ModulePermissions {
  const result = {} as ModulePermissions;
  for (const key of MODULE_KEYS) result[key] = overrides[key] ?? base();
  return result;
}

const STRUCTURE_READ: Overrides = {
  branches: readOnly(),
  departments: readOnly(),
  designations: readOnly(),
};

/** The five request kinds (Approvals): see, add for staff, approve or reject, revoke. */
const ALL_REQUESTS: Overrides = {
  manual_logs: fullAccess(),
  leave_requests: fullAccess(),
  overtime_requests: fullAccess(),
  training_requests: fullAccess(),
  shift_change_requests: fullAccess(),
};

/** Defaults keep today's access: what each role could already see or do. */
export const DEFAULT_ROLE_PERMISSIONS: Record<Role, ModulePermissions> = {
  COMPANY_ADMIN: buildRole({}, fullAccess),
  HR_ADMIN: buildRole({
    ...STRUCTURE_READ,
    employees: fullAccess(),
    employee_groups: fullAccess(),
    biometric_pins: fullAccess(),
    shifts: fullAccess(),
    break_policies: fullAccess(),
    timetables: fullAccess(),
    shift_assignments: fullAccess(),
    daily_attendance: fullAccess(),
    punches: readOnly(),
    ...ALL_REQUESTS,
    reports: readOnly(),
    users: fullAccess(),
    policy_rules: readOnly(),
  }),
  BRANCH_ADMIN: buildRole({
    ...STRUCTURE_READ,
    employees: fullAccess(),
    employee_groups: fullAccess(),
    biometric_pins: fullAccess(),
    devices: fullAccess(),
    broadcasts: fullAccess(),
    daily_attendance: readOnly(),
    punches: readOnly(),
    ...ALL_REQUESTS,
    reports: readOnly(),
    users: fullAccess(),
    policy_rules: readOnly(),
  }),
  MANAGER: buildRole({
    ...STRUCTURE_READ,
    employees: readOnly(),
    employee_groups: readOnly(),
    // They decide their team's manual logs and leave, so they see the team's days (own-team access limits it).
    daily_attendance: readOnly(),
    ...ALL_REQUESTS,
  }),
  // The employee portal is self-service only: no company lists (own punches and requests use /mine routes).
  EMPLOYEE: buildRole({}),
};

/** The seven combined flags used before per-module permissions existed. */
export interface LegacyPermissionFlags {
  canManageStructure: boolean;
  canManageWorkforce: boolean;
  canManageDevices: boolean;
  canManageShifts: boolean;
  canApproveRequests: boolean;
  canExportReports: boolean;
  canViewPunches: boolean;
}

/**
 * One-time conversion of a stored role row that still only has the old flags.
 * Each old flag is copied into every module it used to cover, as separate entries,
 * so admins can then change each module on its own.
 */
export function modulesFromLegacyFlags(flags: LegacyPermissionFlags, role: Role): ModulePermissions {
  const defaults = DEFAULT_ROLE_PERMISSIONS[role] ?? DEFAULT_ROLE_PERMISSIONS.EMPLOYEE;
  const pick = (on: boolean, whenOn: ActionFlags, whenOff: ActionFlags = noAccess()) =>
    on ? whenOn : whenOff;
  const manager = ["COMPANY_ADMIN", "HR_ADMIN", "BRANCH_ADMIN"].includes(role);
  // The employee portal is self-service only, so employees do not read the company structure.
  const structureRead = role === "EMPLOYEE" ? noAccess() : readOnly();

  return {
    branches: pick(flags.canManageStructure, fullAccess(), structureRead),
    departments: pick(flags.canManageStructure, fullAccess(), structureRead),
    designations: pick(flags.canManageStructure, fullAccess(), structureRead),
    employees: pick(flags.canManageWorkforce, fullAccess(), pick(flags.canApproveRequests, readOnly())),
    employee_groups: pick(flags.canManageWorkforce, fullAccess(), pick(flags.canApproveRequests, readOnly())),
    biometric_pins: pick(flags.canManageWorkforce, fullAccess()),
    devices: pick(flags.canManageDevices, fullAccess()),
    broadcasts: pick(flags.canManageDevices, fullAccess()),
    shifts: pick(flags.canManageShifts, fullAccess()),
    break_policies: pick(flags.canManageShifts, fullAccess()),
    timetables: pick(flags.canManageShifts, fullAccess()),
    shift_assignments: pick(flags.canManageShifts, fullAccess()),
    // Approvers decide manual logs and leave from the days they affect, so they read attendance too.
    daily_attendance: pick(
      flags.canManageShifts,
      fullAccess(),
      pick(flags.canExportReports || flags.canApproveRequests, readOnly())
    ),
    punches: pick(
      flags.canManageWorkforce || flags.canManageDevices || flags.canViewPunches,
      readOnly(),
    ),
    manual_logs: pick(flags.canApproveRequests, fullAccess()),
    leave_requests: pick(flags.canApproveRequests, fullAccess()),
    overtime_requests: pick(flags.canApproveRequests, fullAccess()),
    training_requests: pick(flags.canApproveRequests, fullAccess()),
    shift_change_requests: pick(flags.canApproveRequests, fullAccess()),
    reports: pick(flags.canExportReports, readOnly()),
    // No old flag covered pay: it is never carried over.
    payroll: noAccess(),
    users: manager ? defaults.users : noAccess(),
    policy_rules: manager ? defaults.policy_rules : noAccess(),
    audit_logs: defaults.audit_logs,
  };
}
