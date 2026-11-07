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
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { CreateMessageDto } from "./dto";
import { MessagesService } from "./messages.service";

@ApiTags("Devices & Hardware (Area D)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller("messages")
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  /**
   * Resolves tenant + branch scope and enforces the canManageDevices permission.
   * BRANCH_ADMIN users are pinned to their own branch; everyone else with device
   * permission works across the whole organization (branchScope = null).
   */
  private getScope(user: UserResponseDto): { orgId: string; branchScope: string | null } {
    if (!user.organizationId) {
      throw new UnauthorizedException("User does not belong to an active company context.");
    }
    const allowed = user.role === "COMPANY_ADMIN" || user.permissions?.canManageDevices === true;
    if (!allowed) {
      throw new ForbiddenException("Your role is not permitted to send device messages.");
    }
    if (user.role === "BRANCH_ADMIN") {
      if (!user.branchId) {
        throw new ForbiddenException("Branch Admin account is not assigned to a branch.");
      }
      return { orgId: user.organizationId, branchScope: user.branchId };
    }
    return { orgId: user.organizationId, branchScope: null };
  }

  @Get()
  @ApiOperation({
    summary: "List device messages with delivery counts",
    description: "Latest 100 messages. Branch Admins only see messages for their own branch.",
  })
  async list(@CurrentUser() user: UserResponseDto) {
    const { orgId, branchScope } = this.getScope(user);
    return this.messagesService.list(orgId, branchScope);
  }

  @Get("options")
  @ApiOperation({
    summary: "Branches, departments, designations and employees for the compose form",
  })
  async options(@CurrentUser() user: UserResponseDto) {
    const { orgId, branchScope } = this.getScope(user);
    return this.messagesService.getOptions(orgId, branchScope);
  }

  @Get(":id")
  @ApiOperation({ summary: "Message detail with per-device delivery status" })
  async getOne(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    const { orgId, branchScope } = this.getScope(user);
    return this.messagesService.getOne(orgId, id, branchScope);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Send a message to device screens",
    description:
      "PRIVATE targets one employee; PUBLIC targets branches, departments and designations. " +
      "The message is queued (PENDING) for every active device in the targeted branches.",
  })
  async create(@CurrentUser() user: UserResponseDto, @Body() dto: CreateMessageDto) {
    const { orgId, branchScope } = this.getScope(user);
    return this.messagesService.create(orgId, user.id, dto, branchScope);
  }

  @Delete(":id")
  @ApiOperation({
    summary: "Delete a message and its delivery records",
    description: "Branch Admins cannot delete messages that also target other branches.",
  })
  async remove(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    const { orgId, branchScope } = this.getScope(user);
    return this.messagesService.remove(orgId, id, branchScope);
  }
}
