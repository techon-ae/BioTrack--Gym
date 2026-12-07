import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { MAX_ATTACHMENT_BYTES } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { PayrollEntriesService, type UploadedReceipt } from "./payroll-entries.service";
import { PayrollLoansService } from "./payroll-loans.service";
import { actorOf, orgOf } from "./payroll-actor";
import { PayrollEntryQueryDto, PayrollLoanQueryDto, PayrollMonthDto, SavePayrollEntryDto, SavePayrollLoanDto } from "./dto";

const idPipe = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException("Invalid id.") });
const monthPipe = { transform: (v: string) => (/^20\d{2}-(0[1-9]|1[0-2])$/.test(v) ? v : Promise.reject(new BadRequestException("Choose a month."))) };

/** One-off pay: extras, salary advances, reimbursements with receipts, and loans. */
@ApiTags("Payroll")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("payroll")
export class PayrollEntriesController {
  constructor(
    private readonly entries: PayrollEntriesService,
    private readonly loans: PayrollLoansService
  ) {}

  @Get("entries")
  @RequirePermission(["payroll", "read"])
  @ApiOperation({ summary: "Extras, advances and reimbursements of the people in my data access (paged)" })
  list(@CurrentUser() user: UserResponseDto, @Query() q: PayrollEntryQueryDto) {
    return this.entries.list(orgOf(user), actorOf(user), q);
  }

  @Post("entries")
  @RequirePermission(["payroll", "create"])
  @ApiOperation({ summary: "Add an extra, advance or reimbursement for one month" })
  create(@CurrentUser() user: UserResponseDto, @Body() dto: SavePayrollEntryDto) {
    return this.entries.create(orgOf(user), actorOf(user), dto);
  }

  @Put("entries/:id")
  @RequirePermission(["payroll", "update"])
  @ApiOperation({ summary: "Change an entry whose months are not finalised" })
  update(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Body() dto: SavePayrollEntryDto) {
    return this.entries.update(orgOf(user), actorOf(user), id, dto);
  }

  @Delete("entries/:id")
  @RequirePermission(["payroll", "delete"])
  @ApiOperation({ summary: "Remove an entry whose months are not finalised" })
  remove(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.entries.remove(orgOf(user), actorOf(user), id);
  }

  @Get("entries/:id/receipts")
  @RequirePermission(["payroll", "read"])
  @ApiOperation({ summary: "Receipts of a reimbursement" })
  receipts(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.entries.receipts(orgOf(user), actorOf(user), id);
  }

  @Post("entries/:id/receipts")
  @RequirePermission(["payroll", "create"])
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_ATTACHMENT_BYTES, files: 1 } }))
  @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "Add a PDF, JPEG or PNG receipt (5 MB) to a reimbursement" })
  addReceipt(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @UploadedFile() file?: UploadedReceipt) {
    return this.entries.addReceipt(orgOf(user), actorOf(user), id, file);
  }

  @Get("entries/:id/receipts/:receiptId")
  @RequirePermission(["payroll", "read"])
  @ApiOperation({ summary: "Download a receipt" })
  async receipt(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Param("receiptId", idPipe) receiptId: string) {
    const f = await this.entries.receipt(orgOf(user), actorOf(user), id, receiptId);
    return new StreamableFile(f.data, { type: f.contentType, disposition: `attachment; filename*=UTF-8''${encodeURIComponent(f.fileName)}` });
  }

  @Delete("entries/:id/receipts/:receiptId")
  @RequirePermission(["payroll", "update"])
  @ApiOperation({ summary: "Remove a receipt" })
  removeReceipt(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Param("receiptId", idPipe) receiptId: string) {
    return this.entries.removeReceipt(orgOf(user), actorOf(user), id, receiptId);
  }

  @Get("loans")
  @RequirePermission(["payroll", "read"])
  @ApiOperation({ summary: "Loans with their instalments (paged; open ones unless all=true)" })
  listLoans(@CurrentUser() user: UserResponseDto, @Query() q: PayrollLoanQueryDto) {
    return this.loans.list(orgOf(user), actorOf(user), q);
  }

  @Post("loans")
  @RequirePermission(["payroll", "create"])
  @ApiOperation({ summary: "Add a loan" })
  createLoan(@CurrentUser() user: UserResponseDto, @Body() dto: SavePayrollLoanDto) {
    return this.loans.create(orgOf(user), actorOf(user), dto);
  }

  @Put("loans/:id")
  @RequirePermission(["payroll", "update"])
  @ApiOperation({ summary: "Change a loan (refused when it alters a finalised month)" })
  updateLoan(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Body() dto: SavePayrollLoanDto) {
    return this.loans.update(orgOf(user), actorOf(user), id, dto);
  }

  @Delete("loans/:id")
  @RequirePermission(["payroll", "delete"])
  @ApiOperation({ summary: "Remove a loan with nothing in a finalised month" })
  removeLoan(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.loans.remove(orgOf(user), actorOf(user), id);
  }

  @Post("loans/:id/skips")
  @RequirePermission(["payroll", "update"])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Take no instalment in a month; the rest move one month later" })
  skip(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Body() dto: PayrollMonthDto) {
    return this.loans.skip(orgOf(user), actorOf(user), id, dto.month, true);
  }

  @Delete("loans/:id/skips/:month")
  @RequirePermission(["payroll", "update"])
  @ApiOperation({ summary: "Take the instalment of a skipped month after all" })
  unskip(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Param("month", monthPipe) month: string) {
    return this.loans.skip(orgOf(user), actorOf(user), id, month, false);
  }

  @Post("loans/:id/close")
  @RequirePermission(["payroll", "update"])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Take no more instalments from a month on" })
  close(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Body() dto: PayrollMonthDto) {
    return this.loans.close(orgOf(user), actorOf(user), id, dto.month);
  }

  @Delete("loans/:id/close")
  @RequirePermission(["payroll", "update"])
  @ApiOperation({ summary: "Open a closed loan again" })
  reopen(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.loans.close(orgOf(user), actorOf(user), id, null);
  }
}
