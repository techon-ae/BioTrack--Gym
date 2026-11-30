import { BadRequestException, Injectable } from "@nestjs/common";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { EmployeesService } from "../employees/employees.service";

/** Most people listed back when a name is not clear. */
const MAX_MATCHES = 10;

/** Finds the one person a name, code or User ID means, among those the asker may see. */
@Injectable()
export class PersonFinderService {
  constructor(private readonly employees: EmployeesService) {}

  async find(user: UserResponseDto, who: string): Promise<{ id: string; name: string; code: string }> {
    const found = await this.employees.getEmployees(user.organizationId!, { identity: who, scope: scopeOf(user) }, 1, MAX_MATCHES);
    const people = found.items.map((e) => ({
      id: e.id,
      name: [e.firstName, e.lastName].filter(Boolean).join(" "),
      code: e.employeeCode,
      userId: e.devicePin,
    }));
    const lower = who.toLowerCase();
    // A whole name, code or User ID wins over a part of one.
    const exact = people.filter((p) => p.userId === who || p.code.toLowerCase() === lower || p.name.toLowerCase() === lower);
    const chosen = exact.length === 1 ? exact[0] : people.length === 1 ? people[0] : null;
    if (chosen) return chosen;
    if (people.length === 0) throw new BadRequestException(`No employee this person can see matches "${who}".`);
    const names = people.map((p) => `${p.name} (${p.code})`).join(", ");
    throw new BadRequestException(`${found.total} employees match "${who}": ${names}. Ask which one is meant.`);
  }
}
