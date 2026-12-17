import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from "class-validator";
import { IsDay, Trimmed } from "../../../common/decorators/field.decorator";

const MONEY = /^\d{1,10}(\.\d{1,2})?$/;

export class DayPassDto {
  @ApiProperty() @IsUUID() branchId!: string;
  @ApiProperty({ example: "30.00", description: "The fee for the visit, paid in full now" })
  @Matches(MONEY, { message: "Enter an amount with at most two decimals." })
  amount!: string;
  @ApiProperty() @IsUUID() paymentMethodId!: string;
  @ApiPropertyOptional({ description: "Empty = a walk-in who is not a member" }) @IsOptional() @IsUUID() memberId?: string | null;
  @ApiPropertyOptional() @IsOptional() @Trimmed() @IsString() @MaxLength(100) name?: string;
  @ApiPropertyOptional() @IsOptional() @Trimmed() @IsString() @MaxLength(30) mobile?: string;
  @ApiPropertyOptional({ description: "Card slip or transfer number" }) @IsOptional() @IsString() @MaxLength(100) reference?: string;
}

export class DayPassListQueryDto {
  @ApiPropertyOptional({ example: "2026-12-01" }) @IsOptional() @IsDay({ message: "Use a date such as 2026-12-17." }) from?: string;
  @ApiPropertyOptional({ example: "2026-12-31" }) @IsOptional() @IsDay({ message: "Use a date such as 2026-12-17." }) to?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional({ description: "Invoice number, name or mobile" }) @IsOptional() @IsString() @MaxLength(100) search?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) pageSize?: number;
}
