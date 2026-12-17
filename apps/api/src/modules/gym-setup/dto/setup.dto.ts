import { IsDay } from "../../../common/decorators/field.decorator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";
import { DISCOUNT_SCOPES, DISCOUNT_TYPES, DURATION_UNITS, PAYMENT_METHOD_KINDS } from "@biometric/shared";
import { Trimmed } from "../../../common/decorators/field.decorator";

/** Money as text with at most two decimals, e.g. "300" or "299.50". */
const MONEY = /^\d{1,10}(\.\d{1,2})?$/;

export class ActiveDto {
  @ApiProperty()
  @IsBoolean()
  isActive!: boolean;
}

export class PlanCategoryDto {
  @ApiProperty({ example: "General membership" })
  @Trimmed()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class PlanDto {
  @ApiProperty({ example: "Monthly" })
  @Trimmed()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiPropertyOptional({ description: "Plan group" })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional({ description: "Sold only at this branch; empty = every branch" })
  @IsOptional()
  @IsUUID()
  branchId?: string | null;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(3650)
  durationValue!: number;

  @ApiProperty({ enum: DURATION_UNITS })
  @IsIn(DURATION_UNITS)
  durationUnit!: (typeof DURATION_UNITS)[number];

  @ApiProperty({ example: "300.00" })
  @Matches(MONEY, { message: "Enter the price as a number with at most two decimals." })
  price!: string;

  @ApiPropertyOptional({ description: "Visits allowed; empty = unlimited" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  visitLimit?: number | null;

  @ApiPropertyOptional({ description: "Days a membership may be stopped (frozen) in total" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  maxStopDays?: number;

  @ApiPropertyOptional({ description: "Weekdays allowed, 0 = Sunday; empty = every day", type: [Number] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  permittedDays?: number[] | null;

  @ApiPropertyOptional({ description: "Hours members of this plan may come in; empty = no hours limit from the plan" })
  @IsOptional()
  @IsUUID()
  accessTimezoneId?: string | null;

  @ApiPropertyOptional({ description: "Doors this plan opens; empty = every door of its branch", type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID("all", { each: true })
  doorIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class PaymentMethodDto {
  @ApiProperty({ example: "Cash" })
  @Trimmed()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;

  @ApiProperty({ enum: PAYMENT_METHOD_KINDS })
  @IsIn(PAYMENT_METHOD_KINDS)
  kind!: (typeof PAYMENT_METHOD_KINDS)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class DiscountDto {
  @ApiProperty({ example: "Welcome 10%" })
  @Trimmed()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ example: "WELCOME10" })
  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9_-]*$/, { message: "A code is letters, digits, - and _ only." })
  code?: string | null;

  @ApiProperty({ enum: DISCOUNT_TYPES })
  @IsIn(DISCOUNT_TYPES)
  type!: (typeof DISCOUNT_TYPES)[number];

  @ApiProperty({ example: "10" })
  @IsNumberString({}, { message: "Enter the value as a number." })
  @Matches(MONEY, { message: "Enter the value with at most two decimals." })
  value!: string;

  @ApiPropertyOptional({ enum: DISCOUNT_SCOPES })
  @IsOptional()
  @IsIn(DISCOUNT_SCOPES)
  appliesTo?: (typeof DISCOUNT_SCOPES)[number];

  @ApiPropertyOptional({ example: "2026-12-01" })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsDay()
  validFrom?: string | null;

  @ApiPropertyOptional({ example: "2026-12-31" })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsDay()
  validUntil?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class TrainerDto {
  @ApiProperty({ example: "Coach Sam" })
  @Trimmed()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  mobile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({ description: "The branch they mainly work in" })
  @IsOptional()
  @IsUUID()
  branchId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
