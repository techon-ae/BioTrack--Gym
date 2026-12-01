import { Type } from "class-transformer";
import { IsBoolean, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Trimmed } from "../../../common/decorators/field.decorator";

const MAX_LIMIT = 1_000_000;

/**
 * What the Super Admin sets for a company, when adding it and when editing it. For limits, price and
 * end date, null (or left out) means none.
 */
export class CompanySettingsDto {
  @ApiProperty({ example: "Acme Trading" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "Company name is required" })
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional({ example: "Asia/Dubai" })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  defaultTimezone?: string;

  @ApiPropertyOptional()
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

  @ApiPropertyOptional({ description: "What the company pays, for your own records" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Enter a price with at most 2 decimals" })
  @Min(0)
  @Max(10_000_000)
  price?: number | null;

  @ApiPropertyOptional({ example: "AED" })
  @IsOptional()
  @Matches(/^[A-Z]{3}$/, { message: "Use a 3-letter currency code such as AED" })
  currency?: string;

  @ApiPropertyOptional({ example: "2027-12-31", description: "Last day the company may use the app" })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Use a date like 2027-12-31" })
  validUntil?: string | null;

  @ApiPropertyOptional({ description: "Whether the company has the phone app; left out: unchanged (off for a new company)" })
  @IsOptional()
  @IsBoolean()
  mobileAppEnabled?: boolean;

  @ApiPropertyOptional({ description: "Whether the company has the AI assistant; left out: unchanged (off for a new company)" })
  @IsOptional()
  @IsBoolean()
  assistantEnabled?: boolean;
}
