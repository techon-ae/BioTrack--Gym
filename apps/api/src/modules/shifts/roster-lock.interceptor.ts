import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from "@nestjs/common";
import type { Observable } from "rxjs";
import { RosterService } from "./roster.service";

/**
 * Before any change (POST, PATCH, DELETE) to shifts, time tables, breaks or assignments, lock every
 * finished day first. That way an edit can only ever affect today and later, never a day that has
 * already been worked.
 */
@Injectable()
export class RosterLockInterceptor implements NestInterceptor {
  constructor(private readonly roster: RosterService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const req = context.switchToHttp().getRequest<{
      method: string;
      user?: { organizationId?: string };
    }>();
    const organizationId = req.user?.organizationId;
    if (req.method !== "GET" && organizationId) {
      await this.roster.lockBeforeChange(organizationId);
    }
    return next.handle();
  }
}
