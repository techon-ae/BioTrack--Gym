import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { PayrollFormulasService, type FormulaActor } from "./payroll-formulas.service";
import { SaveFormulaDto } from "./dto";

const idPipe = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException("Invalid id.") });

const actorOf = (user: UserResponseDto): FormulaActor => ({ userId: user.id, scope: scopeOf(user) });
// scopeOf refuses an account with no company.
const orgOf = (user: UserResponseDto) => {
  scopeOf(user);
  return user.organizationId as string;
};

@ApiTags("Payroll")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("payroll/formulas")
export class PayrollFormulasController {
  constructor(private readonly formulas: PayrollFormulasService) {}

  @Get()
  @RequirePermission(["payroll", "read"])
  @ApiOperation({ summary: "The company's salary formulas" })
  list(@CurrentUser() user: UserResponseDto) {
    return this.formulas.list(orgOf(user));
  }

  @Post()
  @RequirePermission(["payroll", "create"])
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Add a salary formula (whole company access)" })
  create(@CurrentUser() user: UserResponseDto, @Body() dto: SaveFormulaDto) {
    return this.formulas.create(orgOf(user), actorOf(user), dto);
  }

  @Put(":id")
  @RequirePermission(["payroll", "update"])
  @ApiOperation({ summary: "Change a salary formula" })
  update(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Body() dto: SaveFormulaDto) {
    return this.formulas.update(orgOf(user), actorOf(user), id, dto);
  }

  @Delete(":id")
  @RequirePermission(["payroll", "delete"])
  @ApiOperation({ summary: "Remove a salary formula" })
  remove(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.formulas.remove(orgOf(user), actorOf(user), id);
  }
}
