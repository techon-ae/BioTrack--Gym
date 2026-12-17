import { IsDay } from "../../../common/decorators/field.decorator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { EXPIRY_FILTERS, SUBSCRIPTION_STATUSES } from "@biometric/shared";

const MONEY = /^\d{1,10}(\.\d{1,2})?$/;
const DATE_MSG = { message: "Use a date like 2026-12-31." };
const MONEY_MSG = { message: "Enter an amount with at most two decimals." };

export class MembershipListQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) pageSize?: number;
  @ApiPropertyOptional({ description: "Member name, code, phone or invoice number" })
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @ApiPropertyOptional({ enum: EXPIRY_FILTERS }) @IsOptional() @IsIn(EXPIRY_FILTERS) expiry?: (typeof EXPIRY_FILTERS)[number];
  @ApiPropertyOptional({ enum: SUBSCRIPTION_STATUSES }) @IsOptional() @IsIn(SUBSCRIPTION_STATUSES) status?: (typeof SUBSCRIPTION_STATUSES)[number];
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() planId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() trainerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() memberId?: string;
  @ApiPropertyOptional({ description: "Start date from" }) @IsOptional() @IsDay(DATE_MSG) startFrom?: string;
  @ApiPropertyOptional({ description: "Start date to" }) @IsOptional() @IsDay(DATE_MSG) startTo?: string;
  @ApiPropertyOptional({ description: "End date from" }) @IsOptional() @IsDay(DATE_MSG) endFrom?: string;
  @ApiPropertyOptional({ description: "End date to" }) @IsOptional() @IsDay(DATE_MSG) endTo?: string;
  @ApiPropertyOptional({ description: "true: only memberships with money still owed" })
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true")
  unpaid?: boolean;
  @ApiPropertyOptional({ description: "true: only memberships with money owed whose next due date has passed" })
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true")
  overdue?: boolean;
  @ApiPropertyOptional({ description: "true: only each member's latest membership that is not cancelled (so a renewed one is not listed as expired)" })
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true")
  latest?: boolean;
  @ApiPropertyOptional({ description: "true: only memberships that are not stopped or cancelled and whose member has no plan after it (due list)" })
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true")
  dueList?: boolean;
}

export class PaymentInputDto {
  @ApiProperty() @IsUUID() paymentMethodId!: string;
  @ApiProperty({ example: "300.00" }) @Matches(MONEY, MONEY_MSG) amount!: string;
  @ApiPropertyOptional({ description: "Card slip, transfer or cheque number" })
  @IsOptional() @IsString() @MaxLength(100) reference?: string;
  @ApiPropertyOptional({ description: "Day the rest is promised, used only while money is still owed" })
  @IsOptional() @IsDay(DATE_MSG) nextDueDate?: string;
}

class MembershipTermsDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() trainerUserId?: string | null;
  @ApiPropertyOptional({ description: "Plan price before the discount; empty = the plan's price" })
  @IsOptional() @Matches(MONEY, MONEY_MSG) price?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() discountId?: string | null;
  @ApiPropertyOptional({ description: "Extra amount taken off by hand" })
  @IsOptional() @Matches(MONEY, MONEY_MSG) extraDiscount?: string;
  @ApiPropertyOptional({ type: [Number], description: "Weekdays allowed, 0 = Sunday; empty = the plan's" })
  @IsOptional() @IsArray() @ArrayMaxSize(7) @IsInt({ each: true }) @Min(0, { each: true }) @Max(6, { each: true })
  permittedDays?: number[] | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string | null;
}

export class CreateMembershipDto extends MembershipTermsDto {
  @ApiProperty() @IsUUID() memberId!: string;
  @ApiProperty() @IsUUID() planId!: string;
  @ApiPropertyOptional({ description: "Empty = the member's branch" }) @IsOptional() @IsUUID() branchId?: string;
  @ApiProperty({ example: "2026-12-14" }) @IsDay(DATE_MSG) startDate!: string;
  @ApiPropertyOptional({ description: "Empty = worked out from the plan" }) @IsOptional() @IsDay(DATE_MSG) endDate?: string;
  @ApiPropertyOptional({ type: PaymentInputDto }) @IsOptional() @ValidateNested() @Type(() => PaymentInputDto) payment?: PaymentInputDto;
}

export class UpdateMembershipDto extends MembershipTermsDto {
  @ApiProperty() @IsDay(DATE_MSG) startDate!: string;
  @ApiProperty() @IsDay(DATE_MSG) endDate!: string;
}

export class RenewMembershipDto extends MembershipTermsDto {
  @ApiPropertyOptional({ description: "Empty = the same plan" }) @IsOptional() @IsUUID() planId?: string;
  @ApiPropertyOptional({ description: "Empty = the day after the old end, or today" })
  @IsOptional() @IsDay(DATE_MSG) startDate?: string;
  @ApiPropertyOptional({ type: PaymentInputDto }) @IsOptional() @ValidateNested() @Type(() => PaymentInputDto) payment?: PaymentInputDto;
}

export class ReasonDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

export class CancelMembershipDto extends ReasonDto {
  @ApiPropertyOptional({ description: "Also delete (void) the payments taken for it, because the money is given back. Needs the payments delete right. The lines are kept, marked with the reason." })
  @IsOptional()
  @IsBoolean()
  refundPayments?: boolean;
}

export class InvoiceQueryDto {
  @ApiPropertyOptional({ enum: ["full", "small"] }) @IsOptional() @IsIn(["full", "small"]) size?: "full" | "small";
}
