import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsInt, IsIn, IsOptional, IsUUID, Matches, Max, Min } from "class-validator";
import { DASHBOARD_PERIODS, MAX_EXPIRY_DAYS, type DashboardPeriod, type ExpiryDays } from "@biometric/shared";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = "Use a date like 2026-12-31.";

export class GymDashboardQueryDto {
  @ApiPropertyOptional({ enum: DASHBOARD_PERIODS, default: "today" })
  @IsOptional()
  @IsIn(DASHBOARD_PERIODS)
  period?: DashboardPeriod;

  @ApiPropertyOptional({ description: "First day of a custom period" })
  @IsOptional()
  @Matches(DATE, { message: DATE_MESSAGE })
  from?: string;

  @ApiPropertyOptional({ description: "Last day of a custom period" })
  @IsOptional()
  @Matches(DATE, { message: DATE_MESSAGE })
  to?: string;

  @ApiPropertyOptional({ default: 7, minimum: 1, maximum: MAX_EXPIRY_DAYS, description: "How many days ahead the expiring list and count look" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_EXPIRY_DAYS)
  expiryDays?: ExpiryDays;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  branchId?: string;
}
