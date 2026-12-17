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
  /** true = there is only something to see (a report), so Create, Update and Delete never apply. */
  viewOnly?: boolean;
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
    key: "members",
    label: "Member Directory",
    description: "Staff records, transfers and terminations.",
    area: "Workforce",
    enforced: true,
    hints: {
      read: "See member profiles",
      create: "Register new members",
      update: "Edit, transfer or terminate members",
      delete: "Delete member records",
    },
  },
  {
    key: "member_groups",
    label: "Member Groups",
    description: "Reusable member lists.",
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
    key: "punches",
    label: "Punch Log",
    description: "Raw punches collected from devices.",
    area: "Devices",
    enforced: true,
    hints: {
      read: "See the punch log",
      create: "Add manual punches",
      update: "Correct punches",
      delete: "Delete punches",
    },
  },
  {
    key: "memberships",
    label: "Memberships",
    description: "Plans attached to members: stop, activate, renew, invoices.",
    area: "Gym",
    enforced: true,
    hints: {
      read: "See memberships and invoices",
      create: "Sell memberships and take payments",
      update: "Edit, stop, activate and renew memberships",
      delete: "Cancel memberships",
    },
  },
  {
    key: "subscription_plans",
    label: "Plans and plan groups",
    description: "The plans the gym sells and their groups.",
    area: "Gym",
    enforced: true,
    hints: {
      read: "See plans",
      create: "Add plans and groups",
      update: "Edit or switch off plans",
      delete: "Delete unused plans",
    },
  },
  {
    key: "trainers",
    label: "Trainers",
    description: "The coaches named on memberships. They need no login.",
    area: "Gym",
    enforced: true,
    hints: {
      read: "See trainers",
      create: "Add trainers",
      update: "Edit or switch off trainers",
      delete: "Delete unused trainers",
    },
  },
  {
    key: "payment_methods",
    label: "Payment methods",
    description: "How people pay: cash, card, transfer.",
    area: "Gym",
    enforced: true,
    hints: {
      read: "See payment methods",
      create: "Add payment methods",
      update: "Edit or switch off payment methods",
      delete: "Delete unused payment methods",
    },
  },
  {
    key: "discounts",
    label: "Discounts",
    description: "Offers taken off a price.",
    area: "Gym",
    enforced: true,
    hints: {
      read: "See discounts",
      create: "Add discounts",
      update: "Edit or switch off discounts",
      delete: "Delete unused discounts",
    },
  },
  {
    key: "products",
    label: "Products",
    description: "Shop items and their groups, prices, minimum stock and pictures.",
    area: "Inventory",
    enforced: true,
    hints: {
      read: "See products and stock",
      create: "Add products and product groups",
      update: "Edit or switch off products",
      delete: "Delete unused products",
    },
  },
  {
    key: "suppliers",
    label: "Suppliers",
    description: "Companies the gym buys stock from.",
    area: "Inventory",
    enforced: true,
    hints: {
      read: "See suppliers",
      create: "Add suppliers",
      update: "Edit or switch off suppliers",
      delete: "Delete unused suppliers",
    },
  },
  {
    key: "stock_invoices",
    label: "Purchases and opening stock",
    description: "Invoices that add stock: purchases from suppliers and opening stock.",
    area: "Inventory",
    enforced: true,
    hints: {
      read: "See purchase and opening-stock invoices",
      create: "Enter invoices",
      update: "Edit drafts, post and void invoices",
      delete: "Delete draft invoices",
    },
  },
  {
    key: "reports",
    label: "Reports & Export",
    description: "Reports and export (CSV, Excel, PDF).",
    area: "Reports",
    enforced: true,
    hints: {
      read: "View and export reports",
      create: "Create saved reports",
      update: "Edit saved reports",
      delete: "Delete saved reports",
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
  {
    key: "payments",
    label: "Payments",
    description: "Money received from members.",
    area: "Gym",
    enforced: true,
    hints: {
      read: "See payments",
      create: "Take payments",
      update: "Edit payments",
      delete: "Delete payments",
    },
  },
  {
    key: "pos",
    label: "Point of Sale",
    description: "The cash counter for shop sales.",
    area: "Shop",
    enforced: true,
    hints: {
      read: "Open the POS",
      create: "Make sales",
      update: "Change prices and discounts",
      delete: "Cancel sales",
    },
  },
  {
    key: "inventory",
    label: "Inventory",
    description: "Products, categories, suppliers and stock.",
    area: "Shop",
    enforced: false,
    hints: {
      read: "See products and stock",
      create: "Add products and stock",
      update: "Edit products",
      delete: "Delete products",
    },
  },
  {
    key: "invoices",
    label: "Invoices",
    description: "Sales invoices: payment, receipts and cancelling.",
    area: "Shop",
    enforced: true,
    hints: {
      read: "See invoices",
      create: "Create invoices",
      update: "Edit invoices and take payment",
      delete: "Delete invoices",
    },
  },
  {
    key: "doors",
    label: "Doors",
    description: "Doors and anti-passback.",
    area: "Devices",
    enforced: true,
    hints: {
      read: "See doors",
      create: "Add doors",
      update: "Edit doors and open them",
      delete: "Delete doors",
    },
  },
  {
    key: "areas",
    label: "Areas",
    description: "Zones inside a gym that group doors and devices.",
    area: "Devices",
    enforced: true,
    hints: {
      read: "See areas",
      create: "Add areas",
      update: "Edit areas",
      delete: "Delete areas",
    },
  },
  {
    key: "timezones",
    label: "Access Timezones",
    description: "The hours members are allowed in.",
    area: "Devices",
    enforced: true,
    hints: {
      read: "See timezones",
      create: "Add timezones",
      update: "Edit and send to devices",
      delete: "Delete timezones",
    },
  },
  {
    key: "settings",
    label: "Gym Settings",
    description: "Tax, email, member rules and device options.",
    area: "Settings",
    enforced: true,
    hints: {
      read: "See settings",
      create: "Add settings",
      update: "Change settings",
      delete: "Remove settings",
    },
  },
  {
    key: "whatsapp",
    label: "WhatsApp",
    description: "WhatsApp connection, reminders and templates.",
    area: "Settings",
    enforced: true,
    hints: {
      read: "See WhatsApp setup",
      create: "Add templates",
      update: "Change the setup and templates",
      delete: "Remove templates",
    },
  },
  {
    key: "report_daily",
    label: "Daily Report",
    description: "The day's sales and payments.",
    area: "Gym reports",
    enforced: false,
    viewOnly: true,
    hints: { read: "View and export this report", create: "", update: "", delete: "" },
  },
  {
    key: "report_billing",
    label: "Billing Report",
    description: "Invoices and what was billed.",
    area: "Gym reports",
    enforced: false,
    viewOnly: true,
    hints: { read: "View and export this report", create: "", update: "", delete: "" },
  },
  {
    key: "report_person_balance",
    label: "Person Balance",
    description: "Who still owes money.",
    area: "Gym reports",
    enforced: false,
    viewOnly: true,
    hints: { read: "View and export this report", create: "", update: "", delete: "" },
  },
  {
    key: "report_product",
    label: "Product Report",
    description: "Quantity sold, revenue, discount and tax.",
    area: "Gym reports",
    enforced: false,
    viewOnly: true,
    hints: { read: "View and export this report", create: "", update: "", delete: "" },
  },
  {
    key: "report_sales",
    label: "Sales Report",
    description: "Shop sales.",
    area: "Gym reports",
    enforced: false,
    viewOnly: true,
    hints: { read: "View and export this report", create: "", update: "", delete: "" },
  },
  {
    key: "report_active_subscriptions",
    label: "Active Subscriptions",
    description: "Memberships running now.",
    area: "Gym reports",
    enforced: false,
    viewOnly: true,
    hints: { read: "View and export this report", create: "", update: "", delete: "" },
  },
  {
    key: "report_new_subscriptions",
    label: "New Subscriptions",
    description: "Memberships started in a period.",
    area: "Gym reports",
    enforced: false,
    viewOnly: true,
    hints: { read: "View and export this report", create: "", update: "", delete: "" },
  },
  {
    key: "report_expired_subscriptions",
    label: "Expired Subscriptions",
    description: "Memberships that ended.",
    area: "Gym reports",
    enforced: false,
    viewOnly: true,
    hints: { read: "View and export this report", create: "", update: "", delete: "" },
  },
  {
    key: "report_new_clients",
    label: "New Clients",
    description: "Members who joined in a period.",
    area: "Gym reports",
    enforced: false,
    viewOnly: true,
    hints: { read: "View and export this report", create: "", update: "", delete: "" },
  },
  {
    key: "report_old_renewing_clients",
    label: "Old Renewing Clients",
    description: "Older members who renewed.",
    area: "Gym reports",
    enforced: false,
    viewOnly: true,
    hints: { read: "View and export this report", create: "", update: "", delete: "" },
  },
  {
    key: "report_new_renewing_clients",
    label: "New and Renewing Clients",
    description: "Joiners and renewals together.",
    area: "Gym reports",
    enforced: false,
    viewOnly: true,
    hints: { read: "View and export this report", create: "", update: "", delete: "" },
  },
  {
    key: "report_non_renewing_clients",
    label: "Non-Renewing Clients",
    description: "Members who did not come back.",
    area: "Gym reports",
    enforced: false,
    viewOnly: true,
    hints: { read: "View and export this report", create: "", update: "", delete: "" },
  },
  {
    key: "report_trainer_sessions",
    label: "Trainers Sessions",
    description: "Sessions each trainer gave.",
    area: "Gym reports",
    enforced: false,
    viewOnly: true,
    hints: { read: "View and export this report", create: "", update: "", delete: "" },
  },
] as const satisfies readonly PermissionModuleDef[];

export type ModuleKey = (typeof PERMISSION_MODULES)[number]["key"];
export type ModulePermissions = Record<ModuleKey, ActionFlags>;

export const MODULE_KEYS: readonly ModuleKey[] = PERMISSION_MODULES.map((m) => m.key);

/**
 * Who may load the branch, department and designation lists. Their own module opens the
 * page; the others only need them as pickers (the register and transfer forms, the device
 * form, account access, the header branch picker), so a role allowed to work on members,
 * devices or accounts is never stuck with empty choices. Data access still limits the lists.
 */
export const STRUCTURE_LIST_READERS = {
  branches: ["branches", "members", "devices", "users", "memberships", "subscription_plans", "trainers", "payments", "stock_invoices", "products", "doors", "areas", "pos", "invoices"],
  departments: ["departments", "members", "users"],
  designations: ["designations", "members"],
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

const VIEW_ONLY: ReadonlySet<string> = new Set(
  (PERMISSION_MODULES as readonly PermissionModuleDef[]).filter((m) => m.viewOnly).map((m) => m.key),
);

/** A view-only module keeps Read and nothing else, so "Full access" means "View only" there. */
export function fitFlagsToModule(module: ModuleKey, flags: ActionFlags): ActionFlags {
  return VIEW_ONLY.has(module) ? { create: false, read: flags.read, update: false, delete: false } : flags;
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
    const flags = given ? normalizeActionFlags(given) : fallback ? { ...fallback[key] } : noAccess();
    result[key] = fitFlagsToModule(key, flags);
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
  for (const key of MODULE_KEYS) result[key] = fitFlagsToModule(key, overrides[key] ?? base());
  return result;
}

const STRUCTURE_READ: Overrides = {
  branches: readOnly(),
  departments: readOnly(),
  designations: readOnly(),
};

/** Front desk work: sell and manage memberships; setup lists are read for the forms. */
const GYM_DESK: Overrides = {
  memberships: fullAccess(),
  subscription_plans: readOnly(),
  payment_methods: readOnly(),
  trainers: readOnly(),
  discounts: readOnly(),
  payments: fullAccess(),
  products: readOnly(),
  pos: fullAccess(),
  invoices: fullAccess(),
};

/** Doors and areas of a branch; the access hours are company-wide, so they are only read. */
const DOOR_DESK: Overrides = {
  doors: fullAccess(),
  areas: fullAccess(),
  timezones: readOnly(),
};

/** Stock work at a branch: enter the invoices that add stock; products and suppliers are company-wide lists, read here. */
const STOCK_KEEPER: Overrides = {
  products: readOnly(),
  suppliers: readOnly(),
  stock_invoices: fullAccess(),
};

/** Defaults keep today's access: what each role could already see or do. */
export const DEFAULT_ROLE_PERMISSIONS: Record<Role, ModulePermissions> = {
  COMPANY_ADMIN: buildRole({}, fullAccess),
  HR_ADMIN: buildRole({
    ...STRUCTURE_READ,
    ...GYM_DESK,
    members: fullAccess(),
    member_groups: fullAccess(),
    // The front desk adds a check-in by hand (manual entrance).
    punches: { create: true, read: true, update: false, delete: false },
    reports: readOnly(),
    users: fullAccess(),
  }),
  BRANCH_ADMIN: buildRole({
    ...STRUCTURE_READ,
    ...GYM_DESK,
    ...STOCK_KEEPER,
    ...DOOR_DESK,
    members: fullAccess(),
    member_groups: fullAccess(),
    devices: fullAccess(),
    // The front desk adds a check-in by hand (manual entrance).
    punches: { create: true, read: true, update: false, delete: false },
    reports: readOnly(),
    users: fullAccess(),
  }),
  MANAGER: buildRole({
    ...STRUCTURE_READ,
    memberships: readOnly(),
    payments: readOnly(),
    members: readOnly(),
    member_groups: readOnly(),
  }),
  // No company lists by default; give a member more with a custom role.
  EMPLOYEE: buildRole({}),
  // A gym member's own login: the same self-service portal as Employee.
  CUSTOMER: buildRole({}),
  // Coaches: see members, their memberships and the plans; cannot sell or change anything.
  TRAINER: buildRole({
    ...STRUCTURE_READ,
    memberships: readOnly(),
    subscription_plans: readOnly(),
    members: readOnly(),
    member_groups: readOnly(),
    punches: readOnly(),
  }),
  // Floor monitor: sees who comes in (members, memberships, punches), nothing else.
  MONITOR: buildRole({
    memberships: readOnly(),
    members: readOnly(),
    punches: readOnly(),
  }),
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
  // Members do not read the company structure by default.
  const structureRead = role === "EMPLOYEE" || role === "CUSTOMER" ? noAccess() : readOnly();

  // Modules newer than the old flags (the gym ones) start with no access.
  return {
    ...buildRole({}),
    branches: pick(flags.canManageStructure, fullAccess(), structureRead),
    departments: pick(flags.canManageStructure, fullAccess(), structureRead),
    designations: pick(flags.canManageStructure, fullAccess(), structureRead),
    members: pick(flags.canManageWorkforce, fullAccess(), pick(flags.canApproveRequests, readOnly())),
    member_groups: pick(flags.canManageWorkforce, fullAccess(), pick(flags.canApproveRequests, readOnly())),
    devices: pick(flags.canManageDevices, fullAccess()),
    punches: pick(
      flags.canManageWorkforce || flags.canManageDevices || flags.canViewPunches,
      readOnly(),
    ),
    reports: pick(flags.canExportReports, readOnly()),
    users: manager ? defaults.users : noAccess(),
    audit_logs: defaults.audit_logs,
    memberships: defaults.memberships,
    subscription_plans: defaults.subscription_plans,
    payment_methods: defaults.payment_methods,
    trainers: defaults.trainers,
    discounts: defaults.discounts,
    payments: defaults.payments,
    pos: defaults.pos,
    invoices: defaults.invoices,
    doors: defaults.doors,
    areas: defaults.areas,
    timezones: defaults.timezones,
    products: defaults.products,
    suppliers: defaults.suppliers,
    stock_invoices: defaults.stock_invoices,
  };
}
