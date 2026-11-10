import { useMemo } from "react";
import { Role } from "@biometric/shared";

type InBranch = { branchId?: string | null };

interface SidebarCountSources {
  /** Branch picked in the header, or null for all branches. */
  activeBranchId: string | null;
  branches: { id: string }[];
  departments: InBranch[];
  designations: unknown[];
  employees: InBranch[];
  groups: unknown[];
  users: (InBranch & { role: string })[];
  devices: InBranch[];
}

/**
 * Sidebar badge numbers, narrowed to the header branch the same way each page narrows
 * its list (search is ignored, so badges do not jump while typing). Designations and
 * groups are company-wide pages, so they keep the company total.
 */
export function useSidebarCounts(s: SidebarCountSources) {
  const { activeBranchId: id, branches, departments, designations, employees, groups, users, devices } = s;
  return useMemo(() => {
    const inBranch = <T extends InBranch>(list: T[]) => (id ? list.filter((x) => x.branchId === id) : list);
    return {
      branches: id ? branches.filter((b) => b.id === id).length : branches.length,
      departments: inBranch(departments).length,
      designations: designations.length,
      employees: inBranch(employees).length,
      groups: groups.length,
      // Company Admins work across every branch, so the Users page lists them under each branch.
      users: id ? users.filter((u) => u.role === Role.COMPANY_ADMIN || u.branchId === id).length : users.length,
      devices: inBranch(devices).length,
    };
  }, [id, branches, departments, designations, employees, groups, users, devices]);
}
