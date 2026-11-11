import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { CreateMessageDto, ListMessagesQueryDto, SearchEmployeesQueryDto } from "./dto";
import { MessagesService } from "./messages.service";

@ApiTags("Devices & Hardware (Area D)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("messages")
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  /**
   * Resolves tenant + branches from the person's data access. The module right (broadcasts
   * read/create/delete) is enforced per route by PermissionsGuard. Reading follows the
   * branches they see; sending, retrying and deleting need Everyone or those branches (null = all).
   */
  private getScope(user: UserResponseDto, mode: "read" | "write"): { orgId: string; branchScope: string[] | null } {
    const scope = scopeOf(user);
    return {
      orgId: user.organizationId as string,
      branchScope: mode === "read" ? scope.branchIds : scope.writableBranchIds,
    };
  }

  @Get()
  @RequirePermission(["broadcasts", "read"])
  @ApiOperation({
    summary: "List device messages with delivery counts",
    description:
      "Newest first, server-paginated, with summary totals. Branch Admins only see messages for their own branch.",
  })
  async list(@CurrentUser() user: UserResponseDto, @Query() query: ListMessagesQueryDto) {
    const { orgId, branchScope } = this.getScope(user, "read");
    return this.messagesService.list(orgId, branchScope, query);
  }

  @Get("options")
  @RequirePermission(["broadcasts", "create"])
  @ApiOperation({
    summary: "Branches, departments and designations for the compose form",
  })
  async options(@CurrentUser() user: UserResponseDto) {
    const { orgId, branchScope } = this.getScope(user, "read");
    return this.messagesService.getOptions(orgId, branchScope);
  }

  @Get("employees")
  @RequirePermission(["broadcasts", "create"])
  @ApiOperation({
    summary: "Search active employees for the private-message picker",
    description: "At most 20 matches, narrowed by name or code and branch / department / designation.",
  })
  async searchEmployees(
    @CurrentUser() user: UserResponseDto,
    @Query() query: SearchEmployeesQueryDto
  ) {
    const { orgId, branchScope } = this.getScope(user, "read");
    return this.messagesService.searchEmployees(orgId, branchScope, query);
  }

  @Get(":id")
  @RequirePermission(["broadcasts", "read"])
  @ApiOperation({ summary: "Message detail with per-device delivery status" })
  async getOne(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    const { orgId, branchScope } = this.getScope(user, "read");
    return this.messagesService.getOne(orgId, id, branchScope);
  }

  @Post()
  @RequirePermission(["broadcasts", "create"])
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Send a message to device screens",
    description:
      "PRIVATE targets one employee; PUBLIC targets branches, departments and designations. " +
      "The message is queued (PENDING) for every active device in the targeted branches.",
  })
  async create(@CurrentUser() user: UserResponseDto, @Body() dto: CreateMessageDto) {
    const { orgId, branchScope } = this.getScope(user, "write");
    return this.messagesService.create(orgId, user.id, dto, branchScope);
  }

  @Post(":id/deliveries/:deviceId/retry")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(["broadcasts", "create"])
  @ApiOperation({
    summary: "Send a failed delivery to its device again",
    description:
      "Only FAILED deliveries of a message that has not ended yet. The device picks it up on its next poll.",
  })
  async retryDelivery(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("deviceId", ParseUUIDPipe) deviceId: string
  ) {
    const { orgId, branchScope } = this.getScope(user, "write");
    return this.messagesService.retryDelivery(orgId, id, deviceId, branchScope);
  }

  @Delete(":id")
  @RequirePermission(["broadcasts", "delete"])
  @ApiOperation({
    summary: "Delete a message and its delivery records",
    description: "Branch Admins cannot delete messages that also target other branches.",
  })
  async remove(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    const { orgId, branchScope } = this.getScope(user, "write");
    return this.messagesService.remove(orgId, id, branchScope);
  }
}
