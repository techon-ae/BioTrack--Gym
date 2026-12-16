import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query, Res, StreamableFile, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { CreateSaleDto, SaleListQueryDto, SaleNotesDto, SalePaymentDto, SaleReceiptQueryDto, SaleVoidDto } from "./dto/sales.dto";
import { SalesReceiptService } from "./sales-receipt.service";
import { SalesService } from "./sales.service";

const Id = () => Param("id", ParseUUIDPipe);

/** Shop sales: the POS makes them; the Invoices page lists, takes payment for, prints and cancels them. */
@ApiTags("Sales")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("sales")
export class SalesController {
  constructor(
    private readonly sales: SalesService,
    private readonly receipts: SalesReceiptService
  ) {}

  @Get("settings")
  @RequirePermission(["invoices", "read"], ["pos", "read"])
  @ApiOperation({ summary: "Whether prices include tax, and the currency" })
  settings(@CurrentUser() user: UserResponseDto) {
    return this.sales.settings(user);
  }

  @Get()
  @RequirePermission(["invoices", "read"], ["pos", "read"])
  @ApiOperation({ summary: "Sales (paged) with totals for what the filters match" })
  list(@CurrentUser() user: UserResponseDto, @Query() q: SaleListQueryDto) {
    return this.sales.list(user, q);
  }

  @Get("export")
  @RequirePermission(["invoices", "read"], ["pos", "read"])
  @ApiOperation({ summary: "The filtered shop sales as an Excel file (first 10,000 rows)" })
  async export(@CurrentUser() user: UserResponseDto, @Query() q: SaleListQueryDto, @Res({ passthrough: true }) res: Response) {
    const file = await this.sales.exportExcel(user, q);
    res.set({
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="sales-invoices.xlsx"',
      "Access-Control-Expose-Headers": "Content-Disposition",
    });
    return new StreamableFile(file);
  }

  @Post()
  @RequirePermission(["pos", "create"])
  @ApiOperation({ summary: "Make a sale: stock goes down; pay now or charge the rest to the member's account" })
  create(@CurrentUser() user: UserResponseDto, @Body() dto: CreateSaleDto) {
    return this.sales.create(user, dto);
  }

  @Get(":id")
  @RequirePermission(["invoices", "read"], ["pos", "read"])
  @ApiOperation({ summary: "One sale with its items and payments" })
  detail(@CurrentUser() user: UserResponseDto, @Id() id: string) {
    return this.sales.detail(user, id);
  }

  @Get(":id/receipt")
  @RequirePermission(["invoices", "read"], ["pos", "read"])
  @ApiOperation({ summary: "Receipt PDF: small (80 mm) or full (A4)" })
  async receipt(@CurrentUser() user: UserResponseDto, @Id() id: string, @Query() q: SaleReceiptQueryDto, @Res({ passthrough: true }) res: Response) {
    const { file, name } = await this.receipts.receipt(user, id, q.size ?? "full");
    res.set({ "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name}"` });
    return new StreamableFile(file);
  }

  @Post(":id/payments")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(["invoices", "update"], ["pos", "create"])
  @ApiOperation({ summary: "Take a payment towards what is still owed (never more)" })
  pay(@CurrentUser() user: UserResponseDto, @Id() id: string, @Body() dto: SalePaymentDto) {
    return this.sales.pay(user, id, dto);
  }

  @Put(":id/notes")
  @RequirePermission(["invoices", "update"])
  @ApiOperation({ summary: "Change the notes of a sale" })
  notes(@CurrentUser() user: UserResponseDto, @Id() id: string, @Body() dto: SaleNotesDto) {
    return this.sales.setNotes(user, id, dto.notes);
  }

  @Post(":id/cancel")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(["invoices", "delete"], ["pos", "delete"])
  @ApiOperation({ summary: "Cancel a sale: stock goes back, payments are voided (nothing is deleted)" })
  cancel(@CurrentUser() user: UserResponseDto, @Id() id: string, @Body() dto: SaleVoidDto) {
    return this.sales.cancel(user, id, dto.reason);
  }
}
