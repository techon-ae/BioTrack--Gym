import { Type } from "class-transformer";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { BILLING_PERIODS, type BillingPeriod } from "@biometric/shared";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PRICE = 10_000_000;
const MAX_LIMIT = 1_000_000;

export class PlanDto {
  @ApiProperty({ example: "Business" })
  @IsString()
  @IsNotEmpty({ message: "Give the plan a name" })
  @MaxLength(50)
  name: string;

  @ApiProperty({ example: 199 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Enter a price with at most 2 decimals" })
  @Min(0)
  @Max(MAX_PRICE)
  price: number;

  @ApiProperty({ example: "AED" })
  @Matches(/^[A-Z]{3}$/, { message: "Use a 3-letter currency code such as AED" })
  currency: string;

  @ApiProperty({ enum: BILLING_PERIODS })
  @IsIn(BILLING_PERIODS)
  billingPeriod: BillingPeriod;

  @ApiPropertyOptional({ description: "Empty: no limit" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_LIMIT)
  maxBranches?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_LIMIT)
  maxEmployees?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_LIMIT)
  maxDevices?: number | null;
}

export class PlanActiveDto {
  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}

export class CreateSubscriptionDto {
  @ApiProperty()
  @IsUUID("all", { message: "Choose a company" })
  companyId: string;

  @ApiProperty()
  @IsUUID("all", { message: "Choose a plan" })
  planId: string;

  @ApiProperty({ example: "2026-12-01" })
  @Matches(DATE, { message: "Use a date like 2026-12-01" })
  startsOn: string;

  @ApiProperty({ example: "2026-12-31" })
  @Matches(DATE, { message: "Use a date like 2026-12-31" })
  endsOn: string;

  @ApiPropertyOptional({ description: "Price agreed with this company; the plan's price when left out" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Enter a price with at most 2 decimals" })
  @Min(0)
  @Max(MAX_PRICE)
  price?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}
