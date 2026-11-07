import { Controller, ForbiddenException, Get, Query, UnauthorizedException, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { PunchesService } from "./punches.service";

@ApiTags("Punch Collection")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("punches")
export class PunchesController {
  constructor(private readonly punchesService: PunchesService) {}

  @Get("mine")
  @ApiOperation({ summary: "List the signed-in employee's own punches (paged, newest first)" })
  mine(
    @CurrentUser() user: UserResponseDto,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    if (!user.employeeId) {
      throw new ForbiddenException("Your account is not linked to an employee record.");
    }
    return this.punchesService.list(
      user.organizationId,
      { employeeId: user.employeeId, from, to },
      null,
      Number(page),
      Number(pageSize),
    );
  }

  @Get()
  @RequirePermission("canViewPunches", "canManageWorkforce", "canManageDevices")
  @ApiOperation({ summary: "List collected punches (paged, newest first)" })
  list(
    @CurrentUser() user: UserResponseDto,
    @Query("branchId") branchId?: string,
    @Query("employeeId") employeeId?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    let scope: string | null = null;
    if (user.role === Role.BRANCH_ADMIN) {
      if (!user.branchId) throw new ForbiddenException("Branch Admin account is not assigned to a branch.");
      scope = user.branchId;
    }
    return this.punchesService.list(
      user.organizationId,
      { branchId, employeeId, from, to },
      scope,
      Number(page),
      Number(pageSize),
    );
  }
}
