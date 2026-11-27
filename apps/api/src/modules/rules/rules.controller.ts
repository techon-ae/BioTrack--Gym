import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { RulesService, type RulesActor } from "./rules.service";
import { HolidaysService } from "./holidays.service";
import {
  CreateRuleSetDto,
  HolidayDto,
  ListRuleSetsQueryDto,
  RulePersonOptionsQueryDto,
  SetRuleSetActiveDto,
  UpdateRuleSetDto,
} from "./dto";

/** A malformed id is a client mistake: answer 400 instead of letting the database fail with a 500. */
const idPipe = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException("Invalid id.") });

@ApiTags("Rules & Holidays (Area E)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("rules")
export class RulesController {
  constructor(
    private readonly rulesService: RulesService,
    private readonly holidaysService: HolidaysService
  ) {}

  /** Tenant of the caller. The policy_rules right for each route is enforced by PermissionsGuard. */
  private orgId(user: UserResponseDto): string {
    if (!user.organizationId) {
      throw new UnauthorizedException("User does not belong to an active company context.");
    }
    return user.organizationId;
  }

  private actor(user: UserResponseDto): RulesActor {
    return { id: user.id, role: user.role, seesEveryone: scopeOf(user).kind === "ALL" };
  }

  @Get()
  @RequirePermission(["policy_rules", "read"])
  @ApiOperation({ summary: "List rule sets, optionally by scope (GLOBAL, DEPARTMENT, GROUP or EMPLOYEE)" })
  list(@CurrentUser() user: UserResponseDto, @Query() query: ListRuleSetsQueryDto) {
    return this.rulesService.list(this.orgId(user), query.scope);
  }

  @Get("targets")
  @RequirePermission(["policy_rules", "read"])
  @ApiOperation({ summary: "Departments and groups a rule set can cover, with the rule set already holding each" })
  targets(@CurrentUser() user: UserResponseDto) {
    return this.rulesService.targets(this.orgId(user));
  }

  @Get("employee-options")
  @RequirePermission(["policy_rules", "read"])
  @ApiOperation({
    summary: "People for the personal rules picker (max 20), with the personal rule set already holding each",
  })
  employeeOptions(@CurrentUser() user: UserResponseDto, @Query() query: RulePersonOptionsQueryDto) {
    return this.rulesService.personOptions(this.orgId(user), scopeOf(user), query.search);
  }

  @Get("group-overlaps")
  @RequirePermission(["policy_rules", "read"])
  @ApiOperation({
    summary: "Employees covered by two or more active group rule sets",
    description: "Only the oldest of those rule sets applies to them.",
  })
  groupOverlaps(@CurrentUser() user: UserResponseDto) {
    return this.rulesService.groupOverlaps(this.orgId(user));
  }

  @Get("holidays")
  @RequirePermission(["policy_rules", "read"])
  @ApiOperation({ summary: "Every holiday of the company, with the rule set (who gets it)" })
  allHolidays(@CurrentUser() user: UserResponseDto) {
    return this.holidaysService.listAll(this.orgId(user));
  }

  @Get(":id")
  @RequirePermission(["policy_rules", "read"])
  @ApiOperation({ summary: "One rule set with its settings, departments and holidays" })
  getOne(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.rulesService.getOne(this.orgId(user), id);
  }

  @Post()
  @RequirePermission(["policy_rules", "create"])
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Add a department, group or personal rule set",
    description: "The single GLOBAL rule set is created with the company and cannot be added again.",
  })
  create(@CurrentUser() user: UserResponseDto, @Body() dto: CreateRuleSetDto) {
    return this.rulesService.create(this.orgId(user), this.actor(user), dto);
  }

  @Patch(":id")
  @RequirePermission(["policy_rules", "update"])
  @ApiOperation({
    summary: "Save a rule set's settings",
    description:
      "Scope and group cannot change. departmentIds (department sets) and employeeIds (personal sets) replace the list.",
  })
  update(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Body() dto: UpdateRuleSetDto) {
    return this.rulesService.update(this.orgId(user), this.actor(user), id, dto);
  }

  @Delete(":id")
  @RequirePermission(["policy_rules", "delete"])
  @ApiOperation({
    summary: "Delete a department, group or personal rule set",
    description: "Its people go back to the next rule set. The Global rule set cannot be deleted.",
  })
  remove(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.rulesService.remove(this.orgId(user), this.actor(user), id);
  }

  @Patch(":id/active")
  @RequirePermission(["policy_rules", "delete"])
  @ApiOperation({
    summary: "Switch a department, group or personal rule set on or off",
    description: "Rule sets are switched off instead of deleted. The Global rule set is always on.",
  })
  setActive(
    @CurrentUser() user: UserResponseDto,
    @Param("id", idPipe) id: string,
    @Body() dto: SetRuleSetActiveDto
  ) {
    return this.rulesService.setActive(this.orgId(user), this.actor(user), id, dto.isActive);
  }

  @Post(":id/holidays")
  @RequirePermission(["policy_rules", "update"])
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Add a holiday (name and date range) to a rule set" })
  addHoliday(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Body() dto: HolidayDto) {
    return this.holidaysService.create(this.orgId(user), this.actor(user), id, dto);
  }

  @Patch(":id/holidays/:holidayId")
  @RequirePermission(["policy_rules", "update"])
  @ApiOperation({ summary: "Change a holiday's name or dates" })
  updateHoliday(
    @CurrentUser() user: UserResponseDto,
    @Param("id", idPipe) id: string,
    @Param("holidayId", idPipe) holidayId: string,
    @Body() dto: HolidayDto
  ) {
    return this.holidaysService.update(this.orgId(user), this.actor(user), id, holidayId, dto);
  }

  @Delete(":id/holidays/:holidayId")
  @RequirePermission(["policy_rules", "update"])
  @ApiOperation({ summary: "Remove a holiday from a rule set" })
  removeHoliday(
    @CurrentUser() user: UserResponseDto,
    @Param("id", idPipe) id: string,
    @Param("holidayId", idPipe) holidayId: string
  ) {
    return this.holidaysService.remove(this.orgId(user), this.actor(user), id, holidayId);
  }
}
