import { Type } from "class-transformer";
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { MAX_LOCK_DAY, type DayStatus } from "@biometric/shared";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = "Use a date like 2026-11-10.";
export const SORTS = [
  "date:asc", "date:desc", "name:asc", "name:desc", "in:asc", "in:desc", "worked:asc", "worked:desc",
] as const;
const STATUSES: DayStatus[] = ["PRESENT", "ABSENT", "HALF_DAY", "LEAVE", "HOLIDAY", "WEEKEND", "INCOMPLETE", "NOT_IN"];

export class DateRangeQueryDto {
  @ApiProperty({ example: "2026-11-01" })
  @Matches(DATE, { message: DATE_MESSAGE })
  from: string;

  @ApiProperty({ example: "2026-11-30" })
  @Matches(DATE, { message: DATE_MESSAGE })
  to: string;
}

/** Daily totals for a range, and the last day's totals per department (the dashboard charts). */
export class OverviewQueryDto extends DateRangeQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  branchId?: string;
}

export class ListAttendanceQueryDto extends DateRangeQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  employeeId?: string;

  @ApiPropertyOptional({ enum: STATUSES })
  @IsOptional()
  @IsIn(STATUSES)
  status?: DayStatus;

  @ApiPropertyOptional({ description: "true: only absent, missing check-out, late or left-early days" })
  @IsOptional()
  @IsIn(["true", "false"])
  attention?: "true" | "false";

  @ApiPropertyOptional({ description: "true: only days the person arrived late (after the grace)" })
  @IsOptional()
  @IsIn(["true", "false"])
  late?: "true" | "false";

  @ApiPropertyOptional({ enum: SORTS, description: "Field and direction, e.g. in:desc" })
  @IsOptional()
  @IsIn(SORTS)
  sort?: (typeof SORTS)[number];

  @ApiPropertyOptional({ description: "Part of the employee's name or code" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;
}

export class DayQueryDto {
  @ApiProperty()
  @IsUUID("4")
  employeeId: string;

  @ApiProperty({ example: "2026-11-10" })
  @Matches(DATE, { message: DATE_MESSAGE })
  date: string;
}

/** One of my own days. */
export class MyDayQueryDto {
  @ApiProperty({ example: "2026-11-10" })
  @Matches(DATE, { message: DATE_MESSAGE })
  date: string;
}

/** Body of "set the attendance lock day". */
export class AttendanceLockDto {
  @ApiPropertyOptional({ nullable: true, example: 5, description: "From this day of each month the month before is locked. Null: no lock." })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_LOCK_DAY)
  lockDay?: number | null;
}

/** Body of "recalculate this one day now". */
export class RecalculateDayDto extends DayQueryDto {}

/** Body of "recalculate these days": everyone in reach, or one employee, branch or department. */
export class RecalculateRangeDto extends DateRangeQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  employeeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  departmentId?: string;

  @ApiPropertyOptional({ description: "Only count the days, queue nothing" })
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}
