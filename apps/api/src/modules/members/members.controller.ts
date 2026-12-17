import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UnauthorizedException,
  ForbiddenException,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
  NotFoundException,
  ParseUUIDPipe,
  Res,
} from "@nestjs/common";
import type { Response } from "express";
import { FileInterceptor } from "@nestjs/platform-express";
import { MEMBER_PHOTO_MAX_BYTES } from "@biometric/shared";
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiCookieAuth, ApiQuery } from "@nestjs/swagger";
import { memberInScope } from "@biometric/shared";
import { scopeOf } from "../../common/scope/scope-filter";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { MembersService } from "./members.service";
import { MemberGroupsService } from "./member-groups.service";
import { MemberPhotoService, type UploadedPhoto } from "./member-photo.service";
import { DeviceSyncSignal } from "../device-sync/device-sync-signal";
import {
  CreateMemberDto,
  UpdateMemberDto,
  WhatsAppOptInDto,
  CreateGroupDto,
  UpdateGroupDto,
} from "./dto";

/**
 * Reads need workforce management OR request-approval rights (so Managers can
 * see their team); every write needs workforce management. EMPLOYEE-role users
 * hold neither by default, so they cannot list the company directory.
 */
@ApiTags("Workforce Management (Area C)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("members")
export class MembersController {
  constructor(
    private readonly membersService: MembersService,
    private readonly groupsService: MemberGroupsService,
    private readonly photos: MemberPhotoService,
    private readonly deviceSync: DeviceSyncSignal,
  ) {}

  private getOrgId(user: UserResponseDto): string {
    if (!user.organizationId) {
      throw new UnauthorizedException("User does not have an active organization context");
    }
    return user.organizationId;
  }

  /** A new or moved member must land inside the person's branches or departments. */
  private assertPlacementInScope(user: UserResponseDto, branchId: string, departmentId: string) {
    if (!memberInScope(scopeOf(user), { branchId, departmentId, groupIds: [] })) {
      throw new ForbiddenException("You can only place members within your data access.");
    }
  }

  /** 404 for a member outside the person's data access, as for another company's. */
  private async assertVisible(user: UserResponseDto, id: string) {
    if (!(await this.membersService.isInScope(this.getOrgId(user), id, scopeOf(user)))) {
      throw new NotFoundException("Member not found in this organization");
    }
  }

  // =========================================================================
  // MEMBERS CRUD & LIFECYCLE
  // =========================================================================
  @Post()
  @RequirePermission(["members", "create"])
  @ApiOperation({
    summary: "Register new Member (Area C)",
    description:
      "Creates a member with branch-dept-designation integrity checks, plan quota enforcement under lock, and automatic orphan punch linking on/after join date.",
  })
  @ApiResponse({ status: 201, description: "Member created successfully" })
  @ApiResponse({ status: 400, description: "Validation failure or plan quota reached" })
  @ApiResponse({ status: 403, description: "Missing permission or branch out of scope" })
  @ApiResponse({ status: 409, description: "Member code or active PIN collision" })
  async createMember(
    @CurrentUser() user: UserResponseDto,
    @Body() dto: CreateMemberDto
  ) {
    // No department picked: the branch's "Unassigned" one, so the scope check below sees a real id.
    dto.departmentId ??= await this.membersService.defaultDepartmentId(this.getOrgId(user), dto.branchId);
    this.assertPlacementInScope(user, dto.branchId, dto.departmentId);
    const member = await this.membersService.createMember(this.getOrgId(user), dto);
    this.deviceSync.request(this.getOrgId(user)); // put them on the branch's terminals
    return member;
  }

  @Post(":id/photo")
  @RequirePermission(["members", "update"])
  @UseInterceptors(FileInterceptor("photo", { limits: { fileSize: MEMBER_PHOTO_MAX_BYTES } }))
  @ApiOperation({ summary: "Set a member's photo (JPEG or PNG, max 1 MB; multipart field \"photo\")" })
  async setPhoto(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) id: string,
    @UploadedFile() file?: UploadedPhoto
  ) {
    await this.assertVisible(user, id);
    const orgId = this.getOrgId(user);
    const saved = await this.photos.save(orgId, id, file);
    // A new photo should reach the terminals of the branch as the person's face.
    this.deviceSync.request(orgId);
    return saved;
  }

  @Delete(":id")
  @RequirePermission(["members", "delete"])
  @ApiOperation({
    summary: "Delete a member",
    description:
      "Only allowed when no login is linked. Their punches stay in the log, unmatched. Also removes them from the branch's devices.",
  })
  @ApiResponse({ status: 409, description: "A login is linked" })
  async deleteMember(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    await this.assertVisible(user, id);
    const orgId = this.getOrgId(user);
    const removed = await this.membersService.deleteMember(orgId, id, user.id);
    this.deviceSync.personRemoved(orgId, removed.branchId, removed.devicePin);
    return { message: `Member ${removed.memberCode} deleted.` };
  }

  @Get(":id/photo")
  @RequirePermission(["members", "read"])
  @ApiOperation({ summary: "A member's photo (image bytes)" })
  async getPhoto(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    await this.assertVisible(user, id);
    const photo = await this.photos.get(this.getOrgId(user), id);
    return new StreamableFile(photo.data, { type: photo.contentType, disposition: "inline" });
  }

  @Delete(":id/photo")
  @RequirePermission(["members", "update"])
  @ApiOperation({ summary: "Remove a member's photo" })
  async removePhoto(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    await this.assertVisible(user, id);
    await this.photos.remove(this.getOrgId(user), id);
    return { message: "Photo removed." };
  }

  @Get()
  @RequirePermission(["members", "read"])
  @ApiOperation({
    summary: "List Members (paged) with filter parameters",
    description:
      "Returns { items, total, page, pageSize }, newest first. Branch Admins only receive their own branch.",
  })
  @ApiQuery({ name: "branchId", required: false })
  @ApiQuery({ name: "departmentId", required: false })
  @ApiQuery({ name: "status", required: false, enum: ["ACTIVE", "INACTIVE", "TERMINATED", "ALL"] })
  @ApiQuery({ name: "search", required: false })
  @ApiQuery({ name: "identity", required: false, description: "Part of the name or code, or the whole User ID (never email or phone)" })
  @ApiQuery({ name: "page", required: false, description: "1-based page number (default 1)" })
  @ApiQuery({ name: "pageSize", required: false, description: "Rows per page (default 50, max 200)" })
  async getMembers(
    @CurrentUser() user: UserResponseDto,
    @Query("branchId") branchId?: string,
    @Query("departmentId") departmentId?: string,
    @Query("status") status?: string,
    @Query("search") search?: string,
    @Query("identity") identity?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string
  ) {
    return this.membersService.getMembers(
      this.getOrgId(user),
      {
        branchId,
        departmentId,
        status,
        search,
        identity,
        scope: scopeOf(user),
      },
      Number(page),
      Number(pageSize)
    );
  }

  @Get("rules")
  @RequirePermission(["members", "read"], ["members", "create"])
  @ApiOperation({ summary: "Gym rules the member form follows (automatic numbers, required fields)" })
  async formRules(@CurrentUser() user: UserResponseDto) {
    return this.membersService.formRules(this.getOrgId(user));
  }

  @Get("export")
  @RequirePermission(["members", "read"])
  @ApiOperation({ summary: "The filtered member list as an Excel file (first 10,000 rows)" })
  async exportMembers(
    @CurrentUser() user: UserResponseDto,
    @Res({ passthrough: true }) res: Response,
    @Query("branchId") branchId?: string,
    @Query("departmentId") departmentId?: string,
    @Query("status") status?: string,
    @Query("search") search?: string,
    @Query("identity") identity?: string
  ) {
    const file = await this.membersService.exportExcel(this.getOrgId(user), { branchId, departmentId, status, search, identity, scope: scopeOf(user) });
    res.set({
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="members.xlsx"',
      "Access-Control-Expose-Headers": "Content-Disposition",
    });
    return new StreamableFile(file);
  }

  @Get("options")
  @RequirePermission(["members", "read"])
  @ApiOperation({
    summary: "All members for pickers (capped at 1000)",
    description: "Unpaged list used by the group-member and user-link pickers.",
  })
  async getMemberOptions(@CurrentUser() user: UserResponseDto) {
    return this.membersService.getMemberOptions(this.getOrgId(user), scopeOf(user));
  }

  @Get("groups")
  @RequirePermission(["member_groups", "read"])
  @ApiOperation({ summary: "List Member Groups (Area C)" })
  async getGroups(@CurrentUser() user: UserResponseDto) {
    return this.groupsService.getGroups(this.getOrgId(user), scopeOf(user));
  }

  @Post("groups")
  @RequirePermission(["member_groups", "create"])
  @ApiOperation({ summary: "Create Member Group (Area C)" })
  async createGroup(
    @CurrentUser() user: UserResponseDto,
    @Body() dto: CreateGroupDto
  ) {
    return this.groupsService.createGroup(this.getOrgId(user), scopeOf(user), dto);
  }

  @Patch("groups/:id")
  @RequirePermission(["member_groups", "update"])
  @ApiOperation({ summary: "Update Member Group & Membership (Area C)" })
  async updateGroup(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateGroupDto
  ) {
    return this.groupsService.updateGroup(this.getOrgId(user), scopeOf(user), id, dto);
  }

  @Delete("groups/:id")
  @RequirePermission(["member_groups", "delete"])
  @ApiOperation({ summary: "Delete Member Group (Area C)" })
  async deleteGroup(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    return this.groupsService.deleteGroup(this.getOrgId(user), scopeOf(user), id);
  }

  @Get(":id")
  @RequirePermission(["members", "read"])
  @ApiOperation({ summary: "Get Member Details by ID" })
  async getMemberById(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const member = await this.membersService.getMemberById(this.getOrgId(user), id);
    await this.assertVisible(user, id);
    return member;
  }

  @Patch(":id/whatsapp")
  @RequirePermission(["members", "update"])
  @ApiOperation({ summary: "Turn automatic WhatsApp messages on or off for one member" })
  async setWhatsapp(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: WhatsAppOptInDto) {
    await this.assertVisible(user, id);
    await this.membersService.setWhatsappOptIn(this.getOrgId(user), id, dto.optIn);
    return { id, whatsappOptIn: dto.optIn, message: dto.optIn ? "WhatsApp messages are on for this member." : "WhatsApp messages are off for this member." };
  }

  @Patch(":id")
  @RequirePermission(["members", "update"])
  @ApiOperation({
    summary: "Update, Transfer, Terminate, or Reactivate Member (Area C)",
    description:
      "Handles transfers with HOD checks & designation rules, terminations with end_date requirement, and reactivations with quota checks.",
  })
  async updateMember(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateMemberDto
  ) {
    const orgId = this.getOrgId(user);
    // Moved to another branch with no department chosen: the new branch's "Unassigned" one.
    if (dto.branchId && !dto.departmentId) {
      const before = await this.membersService.getMemberById(orgId, id);
      if (before.branchId !== dto.branchId) dto.departmentId = await this.membersService.defaultDepartmentId(orgId, dto.branchId);
    }
    const scope = scopeOf(user);
    if (scope.kind !== "ALL") {
      // Only people within the person's access can be changed, and only moved within it.
      const current = await this.membersService.getMemberById(orgId, id);
      await this.assertVisible(user, id);
      if ((dto.branchId || dto.departmentId) && (scope.members.by === "BRANCH" || scope.members.by === "DEPARTMENT")) {
        this.assertPlacementInScope(user, dto.branchId ?? current.branchId, dto.departmentId ?? current.departmentId);
      }
    }
    const updated = await this.membersService.updateMember(orgId, id, dto);
    this.deviceSync.request(orgId);
    return updated;
  }
}
