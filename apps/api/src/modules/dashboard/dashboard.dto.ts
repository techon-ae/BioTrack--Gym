import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsUUID, Matches } from "class-validator";
import { DASHBOARD_PERIODS, EXPIRY_DAY_CHOICES, type DashboardPeriod, type ExpiryDays } from "@biometric/shared";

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

  @ApiPropertyOptional({ enum: EXPIRY_DAY_CHOICES, default: 7, description: "How many days ahead the expiring list looks" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn(EXPIRY_DAY_CHOICES)
  expiryDays?: ExpiryDays;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  branchId?: string;
}
