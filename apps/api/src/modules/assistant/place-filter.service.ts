import { BadRequestException, Injectable } from "@nestjs/common";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { BranchesService } from "../organization/branches.service";
import { DepartmentsService } from "../organization/departments.service";

/** Most names listed back when a branch or department is not clear. */
const MAX_NAMES = 20;

/** The one row meant by a typed name: an exact name wins over a part of one. */
function pick<T extends { name: string }>(rows: T[], wanted: string, kind: string, label: (row: T) => string): T {
  const lower = wanted.toLowerCase();
  const exact = rows.filter((r) => r.name.toLowerCase() === lower);
  const found = exact.length ? exact : rows.filter((r) => r.name.toLowerCase().includes(lower));
  if (found.length === 1) return found[0];
  const names = (found.length ? found : rows).slice(0, MAX_NAMES).map(label).join(", ");
  throw new BadRequestException(
    found.length
      ? `More than one ${kind} matches "${wanted}": ${names}. Ask which one is meant.`
      : `No ${kind} this person can see is called "${wanted}". They can see: ${names || "none"}.`
  );
}

/** Turns the branch and department names a person types into ids, within their data access. */
@Injectable()
export class PlaceFilterService {
  constructor(
    private readonly branches: BranchesService,
    private readonly departments: DepartmentsService
  ) {}

  async resolve(user: UserResponseDto, branch?: string, department?: string): Promise<{ branchId?: string; departmentId?: string }> {
    const scope = scopeOf(user);
    const organizationId = user.organizationId!;
    const branchId = branch
      ? pick(await this.branches.getBranches(organizationId, scope), branch, "branch", (b) => b.name).id
      : undefined;
    if (!department) return { branchId };
    const rows = await this.departments.getDepartments(organizationId, scope);
    const inBranch = branchId ? rows.filter((d) => d.branchId === branchId) : rows;
    return { branchId, departmentId: pick(inBranch, department, "department", (d) => `${d.name} (${d.branchName})`).id };
  }
}
