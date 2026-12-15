import { Role } from "@biometric/shared";

export interface RoleMeta {
  id: Role;
  label: string;
  summary: string;
  /** Administrator (full access) and the self-service logins (Employee, Customer) cannot be edited. */
  locked: boolean;
  /** Shown in the Roles list. The older built-in roles stay in the code so existing logins keep working. */
  listed: boolean;
}

const PORTAL =
  "Self-service portal: their own dashboard, punches and profile, nothing about the company. This cannot be changed; to give someone more, make a custom role.";

export const ROLE_META: RoleMeta[] = [
  { id: Role.COMPANY_ADMIN, label: "Administrator", summary: "Owns the whole company. Always has full access.", locked: true, listed: true },
  { id: Role.EMPLOYEE, label: "Employee", summary: PORTAL, locked: true, listed: true },
  { id: Role.CUSTOMER, label: "Customer", summary: PORTAL, locked: true, listed: true },
  { id: Role.TRAINER, label: "Trainer", summary: "Coaches members. Sees members, their memberships and the plans of their branch.", locked: false, listed: true },
  { id: Role.MONITOR, label: "Monitor", summary: "Watches the floor. Sees who comes in: members, memberships and punches of their branch.", locked: false, listed: true },
  { id: Role.BRANCH_ADMIN, label: "Branch Admin", summary: "Runs one branch. Data stays limited to that branch.", locked: false, listed: false },
  { id: Role.HR_ADMIN, label: "HR Admin", summary: "Works across all branches on people and attendance.", locked: false, listed: false },
  { id: Role.MANAGER, label: "Department Manager", summary: "Looks after a team and approves their requests.", locked: false, listed: false },
];
