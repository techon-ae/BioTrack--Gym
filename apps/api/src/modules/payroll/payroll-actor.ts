import { hasPermission } from "@biometric/shared";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import type { PayrollActor } from "./payroll.service";

export const actorOf = (user: UserResponseDto): PayrollActor => ({
  scope: scopeOf(user),
  userId: user.id,
  role: user.role,
  employeeId: user.employeeId ?? null,
  canUpdate: hasPermission(user.permissions?.modules, "payroll", "update"),
});

// actorOf (through scopeOf) refuses an account with no company.
export const orgOf = (user: UserResponseDto) => user.organizationId as string;
