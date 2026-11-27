import { BadRequestException } from "@nestjs/common";
import { passwordProblem } from "@biometric/shared";

/** Throws a plain-English 400 when a new password does not meet the rule. */
export function assertPasswordAllowed(password: string): void {
  const problem = passwordProblem(password);
  if (problem) throw new BadRequestException(problem);
}
