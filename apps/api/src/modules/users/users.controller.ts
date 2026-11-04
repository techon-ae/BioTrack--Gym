import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiCookieAuth,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { UsersService } from "./users.service";
import { CreateUserDto, UpdateUserStatusDto } from "./dto/create-user.dto";

@ApiTags("User & Role Management (Area B)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller("users")
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  private getOrgId(user: UserResponseDto): string {
    if (!user.organizationId) {
      throw new UnauthorizedException("User does not belong to an active company context.");
    }
    return user.organizationId;
  }

  // ==========================================
  // GET ALL USERS FOR COMPANY
  // ==========================================
  @Get()
  @ApiOperation({
    summary: "List all portal user accounts (Area B)",
    description: "Returns all company users with their assigned role, status, branch, and linked employee record.",
  })
  @ApiResponse({ status: 200, description: "List of company portal users" })
  async getUsers(@CurrentUser() user: UserResponseDto) {
    const orgId = this.getOrgId(user);
    return this.usersService.getUsers(orgId);
  }

  // ==========================================
  // CREATE NEW USER ACCOUNT
  // ==========================================
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Create portal user with role assignment (Area B)",
    description:
      "Validates role boundaries (BRANCH_ADMIN requires branchId, EMPLOYEE requires employeeId), verifies username/email uniqueness per company, and hashes password.",
  })
  @ApiResponse({ status: 201, description: "User account provisioned successfully" })
  @ApiResponse({ status: 400, description: "Invalid role linkage or validation failure" })
  @ApiResponse({ status: 409, description: "Username or email collision within company" })
  async createUser(
    @CurrentUser() user: UserResponseDto,
    @Body() dto: CreateUserDto
  ) {
    const orgId = this.getOrgId(user);
    return this.usersService.createUser(orgId, dto);
  }

  // ==========================================
  // TOGGLE STATUS
  // ==========================================
  @Patch(":id/status")
  @ApiOperation({
    summary: "Toggle user login status (Active / Suspended) (Area B)",
  })
  @ApiResponse({ status: 200, description: "User status updated" })
  @ApiResponse({ status: 404, description: "User not found" })
  async toggleStatus(
    @CurrentUser() user: UserResponseDto,
    @Param("id") userId: string,
    @Body() dto: UpdateUserStatusDto
  ) {
    const orgId = this.getOrgId(user);
    return this.usersService.toggleUserStatus(orgId, userId, dto.isActive);
  }
}

