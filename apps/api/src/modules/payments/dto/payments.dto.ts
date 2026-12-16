import { IsDay } from "../../../common/decorators/field.decorator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from "class-validator";
import { Trimmed } from "../../../common/decorators/field.decorator";

const MONEY = /^\d{1,10}(\.\d{1,2})?$/;
const DATE_MSG = { message: "Use a date like 2026-12-31." };
const MONEY_MSG = { message: "Enter an amount with at most two decimals." };

export class PaymentFiltersDto {
  @ApiPropertyOptional({ description: "Member name or code, invoice number or reference" })
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @ApiPropertyOptional() @IsOptional() @IsDay(DATE_MSG) from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDay(DATE_MSG) to?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() methodId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional({ description: "true: also show deleted payments" })
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true")
  voided?: boolean;
}

export class PaymentListQueryDto extends PaymentFiltersDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) pageSize?: number;
}

export class PaymentExportQueryDto extends PaymentFiltersDto {
  @ApiPropertyOptional({ enum: ["xlsx", "pdf"] }) @IsOptional() @IsIn(["xlsx", "pdf"]) format?: "xlsx" | "pdf";
}

export class UpdatePaymentDto {
  @ApiProperty() @IsUUID() paymentMethodId!: string;
  @ApiProperty({ example: "300.00" }) @Matches(MONEY, MONEY_MSG) amount!: string;
  @ApiPropertyOptional({ description: "Day the money came in; empty = today" })
  @IsOptional() @IsDay(DATE_MSG) paidOn?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) reference?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) notes?: string;
}

export class CreatePaymentDto extends UpdatePaymentDto {
  @ApiProperty({ description: "The membership being paid" }) @IsUUID() subscriptionId!: string;
}

export class VoidPaymentDto {
  @ApiProperty() @Trimmed() @IsString() @IsNotEmpty({ message: "Say why the payment is deleted." }) @MaxLength(300) reason!: string;
}
