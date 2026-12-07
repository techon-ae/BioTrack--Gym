import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { hasPermission } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { PayrollService, type PayrollActor } from "./payroll.service";
import { PayrollStructureService } from "./payroll-structure.service";
import { AddSalaryDto, PayrollListQueryDto, SaveCurrencyDto, SavePaymentDto, SaveStructureDto } from "./dto";

const idPipe = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException("Invalid id.") });

const actorOf = (user: UserResponseDto): PayrollActor => ({
  scope: scopeOf(user),
  userId: user.id,
  role: user.role,
  employeeId: user.employeeId ?? null,
  canUpdate: hasPermission(user.permissions?.modules, "payroll", "update"),
});
// actorOf (through scopeOf) refuses an account with no company.
const orgOf = (user: UserResponseDto) => user.organizationId as string;

@ApiTags("Payroll")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("payroll")
export class PayrollController {
  constructor(
    private readonly payroll: PayrollService,
    private readonly structure: PayrollStructureService
  ) {}

  @Get("employees")
  @RequirePermission(["payroll", "read"])
  @ApiOperation({ summary: "Salary and payment method of the people in my data access (paged)" })
  list(@CurrentUser() user: UserResponseDto, @Query() q: PayrollListQueryDto) {
    return this.payroll.list(orgOf(user), actorOf(user), q);
  }

  @Get("employees/:employeeId")
  @RequirePermission(["payroll", "read"])
  @ApiOperation({ summary: "One person's salary history and payment details" })
  employee(@CurrentUser() user: UserResponseDto, @Param("employeeId", idPipe) employeeId: string) {
    return this.payroll.employee(orgOf(user), actorOf(user), employeeId);
  }

  @Post("employees/:employeeId/salaries")
  @RequirePermission(["payroll", "create"])
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Add a basic monthly salary from a date" })
  addSalary(@CurrentUser() user: UserResponseDto, @Param("employeeId", idPipe) employeeId: string, @Body() dto: AddSalaryDto) {
    return this.payroll.addSalary(orgOf(user), actorOf(user), employeeId, dto);
  }

  @Delete("salaries/:id")
  @RequirePermission(["payroll", "delete"])
  @ApiOperation({ summary: "Remove a salary entered by mistake" })
  removeSalary(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.payroll.removeSalary(orgOf(user), actorOf(user), id);
  }

  @Put("employees/:employeeId/payment")
  @RequirePermission(["payroll", "update"])
  @ApiOperation({ summary: "Save how one person is paid" })
  savePayment(@CurrentUser() user: UserResponseDto, @Param("employeeId", idPipe) employeeId: string, @Body() dto: SavePaymentDto) {
    return this.payroll.savePayment(orgOf(user), actorOf(user), employeeId, dto);
  }

  @Get("employee-options")
  @RequirePermission(["payroll", "read"])
  @ApiOperation({ summary: "People in my data access, for choosing several at once" })
  options(@CurrentUser() user: UserResponseDto) {
    return this.structure.options(orgOf(user), scopeOf(user));
  }

  @Put("structures")
  @RequirePermission(["payroll", "update"])
  @ApiOperation({ summary: "Set which formulas apply to one or many people" })
  saveStructure(@CurrentUser() user: UserResponseDto, @Body() dto: SaveStructureDto) {
    return this.structure.save(orgOf(user), actorOf(user), dto);
  }

  @Put("currency")
  @RequirePermission(["payroll", "update"])
  @ApiOperation({ summary: "Set the payroll currency (whole company access, before any salary is saved)" })
  saveCurrency(@CurrentUser() user: UserResponseDto, @Body() dto: SaveCurrencyDto) {
    return this.payroll.saveCurrency(orgOf(user), actorOf(user), dto.currency);
  }
}
