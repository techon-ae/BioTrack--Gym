import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query, Res, StreamableFile, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { isUUID } from "class-validator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import {
  CreateMembershipDto,
  InvoiceQueryDto,
  MembershipListQueryDto,
  PaymentInputDto,
  CancelMembershipDto,
  ReasonDto,
  RenewMembershipDto,
  UpdateMembershipDto,
} from "./dto/memberships.dto";
import { MembershipsService } from "./memberships.service";
import { MembershipActionsService } from "./membership-actions.service";
import { optionPaging } from "../../common/utils/option-paging";
import { MembershipFilesService } from "./membership-files.service";

/** Plans attached to members: list, sell, change, stop, activate, renew, invoices. */
@ApiTags("Memberships")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("memberships")
export class MembershipsController {
  constructor(
    private readonly memberships: MembershipsService,
    private readonly actions: MembershipActionsService,
    private readonly files: MembershipFilesService
  ) {}

  @Get()
  @RequirePermission(["memberships", "read"])
  @ApiOperation({ summary: "Memberships, paged, with expiry and advanced filters" })
  list(@CurrentUser() user: UserResponseDto, @Query() q: MembershipListQueryDto) {
    return this.memberships.list(user, q);
  }

  @Get("export")
  @RequirePermission(["memberships", "read"])
  @ApiOperation({ summary: "The filtered list as an Excel file (first 10,000 rows)" })
  async export(@CurrentUser() user: UserResponseDto, @Query() q: MembershipListQueryDto, @Res({ passthrough: true }) res: Response) {
    const file = await this.files.excel(user, q);
    res.set({
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="memberships.xlsx"`,
      "Access-Control-Expose-Headers": "Content-Disposition",
    });
    return new StreamableFile(file);
  }

  @Get("member-options")
  @RequirePermission(["memberships", "create"], ["memberships", "update"], ["pos", "read"])
  @ApiOperation({ summary: "Members to sell to (search by name, code or phone, paged with page and pageSize, at most 50 a page)" })
  memberOptions(
    @CurrentUser() user: UserResponseDto,
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string
  ) {
    return this.memberships.memberOptions(user, search, optionPaging(page, pageSize));
  }

  @Get("member-summary")
  @RequirePermission(["memberships", "read"])
  @ApiOperation({ summary: "Current membership and balance of each member (at most 200 ids, comma separated)" })
  memberSummary(@CurrentUser() user: UserResponseDto, @Query("ids") ids?: string) {
    const list = (ids ?? "").split(",").filter((id) => isUUID(id)).slice(0, 200);
    return this.memberships.memberSummary(user, list);
  }

  @Get("trainer-options")
  @RequirePermission(["memberships", "read"])
  @ApiOperation({ summary: "Accounts that can be named as trainer" })
  trainerOptions(@CurrentUser() user: UserResponseDto) {
    return this.memberships.trainerOptions(user);
  }

  @Get(":id")
  @RequirePermission(["memberships", "read"])
  @ApiOperation({ summary: "One membership with its history and payments" })
  detail(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    return this.memberships.detail(user, id);
  }

  @Get(":id/invoice")
  @RequirePermission(["memberships", "read"])
  @ApiOperation({ summary: "Invoice PDF: full (A4) or small (80 mm thermal)" })
  async invoice(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) id: string,
    @Query() q: InvoiceQueryDto,
    @Res({ passthrough: true }) res: Response
  ) {
    const { file, name } = await this.files.invoice(user, id, q.size ?? "full");
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name}"`,
      "Access-Control-Expose-Headers": "Content-Disposition",
    });
    return new StreamableFile(file);
  }

  @Post()
  @RequirePermission(["memberships", "create"])
  @ApiOperation({ summary: "Sell a plan to a member, with an optional first payment" })
  create(@CurrentUser() user: UserResponseDto, @Body() dto: CreateMembershipDto) {
    return this.actions.create(user, dto);
  }

  @Put(":id")
  @RequirePermission(["memberships", "update"])
  @ApiOperation({ summary: "Change dates, trainer, price, discount or days" })
  update(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateMembershipDto) {
    return this.actions.update(user, id, dto);
  }

  @Post(":id/stop")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(["memberships", "update"])
  @ApiOperation({ summary: "Stop (freeze) from today" })
  stop(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.actions.stop(user, id, dto);
  }

  @Post(":id/activate")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(["memberships", "update"])
  @ApiOperation({ summary: "Start a stopped membership again; the stopped days are added to the end" })
  activate(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.actions.activate(user, id, dto);
  }

  @Post(":id/renew")
  @RequirePermission(["memberships", "create"])
  @ApiOperation({ summary: "Sell the next period (same or another plan)" })
  renew(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: RenewMembershipDto) {
    return this.actions.renew(user, id, dto);
  }

  @Post(":id/cancel")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(["memberships", "delete"])
  @ApiOperation({ summary: "Cancel a membership (kept). refundPayments also deletes its payments, which are kept marked with the reason" })
  cancel(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: CancelMembershipDto) {
    return this.actions.cancel(user, id, dto);
  }

  @Post(":id/payments")
  @RequirePermission(["memberships", "update"], ["memberships", "create"])
  @ApiOperation({ summary: "Take a payment towards what is still owed" })
  pay(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: PaymentInputDto) {
    return this.actions.pay(user, id, dto);
  }
}
