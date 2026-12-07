import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission, RequireRoles } from "../../common/decorators/access.decorator";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { PayrollRunsService } from "./payroll-runs.service";
import { actorOf, orgOf } from "./payroll-actor";
import { CalculatePayrollDto, FinalisePayrollDto, PayrollRunQueryDto } from "./dto";

const idPipe = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException("Invalid id.") });

@ApiTags("Payroll")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("payroll/runs")
export class PayrollRunsController {
  constructor(private readonly runs: PayrollRunsService) {}

  @Get()
  @RequirePermission(["payroll", "read"])
  @ApiOperation({ summary: "Calculated months, newest first" })
  list(@CurrentUser() user: UserResponseDto) {
    return this.runs.list(orgOf(user), scopeOf(user));
  }

  @Get(":id")
  @RequirePermission(["payroll", "read"])
  @ApiOperation({ summary: "One month with the pay of the people in my data access (paged)" })
  run(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Query() q: PayrollRunQueryDto) {
    return this.runs.run(orgOf(user), scopeOf(user), id, q);
  }

  @Post()
  @RequirePermission(["payroll", "create"])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Calculate a month that is over, or calculate its draft again" })
  calculate(@CurrentUser() user: UserResponseDto, @Body() dto: CalculatePayrollDto) {
    return this.runs.calculate(orgOf(user), actorOf(user), dto.month);
  }

  @Post(":id/finalise")
  @RequirePermission(["payroll", "update"])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Lock a draft that has no problems" })
  finalise(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Body() dto: FinalisePayrollDto) {
    return this.runs.finalise(orgOf(user), actorOf(user), id, dto.calculatedAt);
  }

  @Post(":id/reopen")
  @RequireRoles(Role.COMPANY_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Return a finalised month to draft (Company Admin)" })
  reopen(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.runs.reopen(orgOf(user), actorOf(user), id);
  }

  @Delete(":id")
  @RequirePermission(["payroll", "delete"])
  @ApiOperation({ summary: "Remove a draft month" })
  remove(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.runs.remove(orgOf(user), actorOf(user), id);
  }
}
