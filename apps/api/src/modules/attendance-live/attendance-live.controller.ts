import { Controller, ForbiddenException, NotFoundException, Sse, UnauthorizedException, UseGuards, type MessageEvent } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import type { Observable } from "rxjs";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { AttendanceLiveService } from "./attendance-live.service";

const orgOf = (user: UserResponseDto): string => {
  if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
  return user.organizationId;
};

/**
 * Live attendance updates as Server-Sent Events. Each message only says which days
 * changed; the page then refetches them. Polling stays as the fallback, so these
 * routes are an extra, never a requirement. Not throttled: one request holds a stream.
 */
@ApiTags("Attendance")
@ApiBearerAuth()
@ApiCookieAuth()
@SkipThrottle()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("attendance")
export class AttendanceLiveController {
  constructor(private readonly live: AttendanceLiveService) {}

  @Sse("stream")
  @RequirePermission(["daily_attendance", "read"])
  @ApiOperation({ summary: "Live stream: which days changed, for people in my data access" })
  stream(@CurrentUser() user: UserResponseDto): Observable<MessageEvent> {
    this.ensureOn();
    return this.live.stream(orgOf(user), { kind: "scope", scope: scopeOf(user) });
  }

  @Sse("mine/stream")
  @ApiOperation({ summary: "Live stream of my own changed days (employee portal)" })
  mine(@CurrentUser() user: UserResponseDto): Observable<MessageEvent> {
    this.ensureOn();
    const org = orgOf(user);
    if (!user.employeeId) throw new ForbiddenException("Your account is not linked to an employee record.");
    return this.live.stream(org, { kind: "self", employeeId: user.employeeId });
  }

  /** Switched off: 404 tells the browser to stop trying and keep polling. */
  private ensureOn() {
    if (!this.live.enabled) throw new NotFoundException("Live updates are switched off.");
  }
}
