import { Role } from "@biometric/shared";

export interface RoleMeta {
  id: Role;
  label: string;
  summary: string;
  /** Company Admin (full access) and Employee (fixed self-service portal) cannot be edited. */
  locked: boolean;
}

export const ROLE_META: RoleMeta[] = [
  { id: Role.COMPANY_ADMIN, label: "Company Admin", summary: "Owns the whole company. Always has full access.", locked: true },
  { id: Role.BRANCH_ADMIN, label: "Branch Admin", summary: "Runs one branch. Data stays limited to that branch.", locked: false },
  { id: Role.HR_ADMIN, label: "HR Admin", summary: "Works across all branches on people and attendance.", locked: false },
  { id: Role.MANAGER, label: "Department Manager", summary: "Looks after a team and approves their requests.", locked: false },
  {
    id: Role.EMPLOYEE,
    label: "Employee",
    summary:
      "Self-service portal: their own dashboard, punches, attendance, shifts and requests, nothing about the company. This cannot be changed; to give an employee more, add a custom role.",
    locked: true,
  },
];
