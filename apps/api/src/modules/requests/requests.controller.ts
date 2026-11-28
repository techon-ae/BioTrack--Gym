import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { CrudAction } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission, RequireRoles } from "../../common/decorators/access.decorator";
import { Role } from "@biometric/shared";
import type { PermissionKey } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { RequestsService } from "./requests.service";
import { toActor } from "./request-access";
import { ApprovalSettingsDto, CreateOwnRequestDto, CreateRequestDto, DecisionDto, ListRequestsQueryDto } from "./dto";

const idPipe = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException("Invalid id.") });

/** Any of the four request modules with this action. The exact type is checked in the service. */
const anyRequest = (action: CrudAction): PermissionKey[] =>
  (["manual_logs", "leave_requests", "overtime_requests", "training_requests", "shift_change_requests"] as const).map(
    (m) => [m, action] as PermissionKey
  );

@ApiTags("Approvals (Area G)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("requests")
export class RequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  // ── The signed-in employee's own requests (no module right needed) ──

  @Get("shift-options")
  @ApiOperation({ summary: "The shifts a shift change can ask for (anyone signed in)" })
  shiftOptions(@CurrentUser() user: UserResponseDto): Promise<{ id: string; name: string }[]> {
    return this.requestsService.shiftOptions(toActor(user).organizationId);
  }

  @Get("mine")
  @ApiOperation({ summary: "My own requests (paged; status defaults to PENDING, ALL for every status)" })
  listMine(@CurrentUser() user: UserResponseDto, @Query() query: ListRequestsQueryDto) {
    return this.requestsService.listMine(toActor(user), query);
  }

  @Post("mine")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Add a request for myself. It always waits for approval." })
  createMine(@CurrentUser() user: UserResponseDto, @Body() dto: CreateOwnRequestDto) {
    return this.requestsService.createOwn(toActor(user), dto);
  }

  @Get("mine/:id")
  @ApiOperation({ summary: "One of my requests, with its history" })
  getMine(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.requestsService.getOne(toActor(user), id, true);
  }

  // ── Approvers ─────────────────────────────────────────────────────

  @Get("settings")
  @ApiOperation({ summary: "Approval settings: whether requests need the manager first, then HR" })
  settings(@CurrentUser() user: UserResponseDto) {
    return this.requestsService.settings(toActor(user).organizationId);
  }

  @Put("settings")
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiOperation({ summary: "Turn two-step approval (manager, then HR) on or off (company admin)" })
  saveSettings(@CurrentUser() user: UserResponseDto, @Body() dto: ApprovalSettingsDto) {
    return this.requestsService.saveSettings(toActor(user), { twoStepApproval: dto.twoStepApproval, requestEmails: dto.requestEmails });
  }

  @Get("pending-counts")
  @ApiOperation({ summary: "Pending requests per type that I can handle" })
  pendingCounts(@CurrentUser() user: UserResponseDto) {
    return this.requestsService.pendingCounts(toActor(user));
  }

  @Get("employee-options")
  @RequirePermission(...anyRequest("create"))
  @ApiOperation({ summary: "Active employees I may add requests for (search, default 20, `limit` up to 1000)" })
  employeeOptions(
    @CurrentUser() user: UserResponseDto,
    @Query("search") search?: string,
    @Query("limit") limit?: string
  ) {
    return this.requestsService.employeeOptions(toActor(user), search, Number(limit) || undefined);
  }

  @Get()
  @RequirePermission(...anyRequest("read"))
  @ApiOperation({
    summary: "Requests I can handle (paged)",
    description: "Managers see their department, Branch Admins their branch, others the whole company.",
  })
  list(@CurrentUser() user: UserResponseDto, @Query() query: ListRequestsQueryDto) {
    return this.requestsService.list(toActor(user), query);
  }

  @Get(":id")
  @RequirePermission(...anyRequest("read"))
  @ApiOperation({ summary: "One request with its full history" })
  getOne(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.requestsService.getOne(toActor(user), id);
  }

  @Post()
  @RequirePermission(...anyRequest("create"))
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Add a request for an employee (auto approve needs the approve right)" })
  create(@CurrentUser() user: UserResponseDto, @Body() dto: CreateRequestDto) {
    return this.requestsService.create(toActor(user), dto);
  }

  @Post(":id/approve")
  @RequirePermission(...anyRequest("update"))
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Approve a pending request (409 if someone already decided it)" })
  approve(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Body() dto: DecisionDto) {
    return this.requestsService.approve(toActor(user), id, dto.note);
  }

  @Post(":id/reject")
  @RequirePermission(...anyRequest("update"))
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Reject a pending request (409 if someone already decided it)" })
  reject(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Body() dto: DecisionDto) {
    return this.requestsService.reject(toActor(user), id, dto.note);
  }

  @Post(":id/revoke")
  @RequirePermission(...anyRequest("delete"))
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Revoke an approved request; its effect stops counting" })
  revoke(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Body() dto: DecisionDto) {
    return this.requestsService.revoke(toActor(user), id, dto.note);
  }
}
