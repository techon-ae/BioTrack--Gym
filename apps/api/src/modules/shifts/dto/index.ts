import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { Type } from "class-transformer";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
// Same as TIME_RE, but an empty string is allowed ("no limit").
const OPTIONAL_TIME_RE = /^(([01]\d|2[0-3]):[0-5]\d)?$/;
const TIME_MSG = "Time must be in 24-hour HH:MM format";

export const PERIOD_TYPES = ["WEEKLY", "DAILY"] as const;
export type PeriodType = (typeof PERIOD_TYPES)[number];

// Step 1: Break time
export class CreateBreakDto {
  @ApiProperty({ example: "Lunch" })
  @IsString()
  @IsNotEmpty({ message: "Break name is required" })
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: "13:00" })
  @Matches(TIME_RE, { message: TIME_MSG })
  startTime: string;

  @ApiProperty({ example: "14:00" })
  @Matches(TIME_RE, { message: TIME_MSG })
  endTime: string;
}
export class UpdateBreakDto extends PartialType(CreateBreakDto) {}

// Step 2: Time table
export class CreateTimeTableDto {
  @ApiProperty({ example: "General 9-6" })
  @IsString()
  @IsNotEmpty({ message: "Time table name is required" })
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: "09:00" })
  @Matches(TIME_RE, { message: TIME_MSG })
  startTime: string;

  @ApiProperty({ example: "18:00" })
  @Matches(TIME_RE, { message: TIME_MSG })
  endTime: string;

  @ApiPropertyOptional({ description: "True for night work that ends the next day" })
  @IsOptional()
  @IsBoolean()
  crossesMidnight?: boolean;

  @ApiPropertyOptional({ example: "08:00", description: "Earliest punch that counts as a check-in. Empty = no limit." })
  @IsOptional()
  @Matches(OPTIONAL_TIME_RE, { message: TIME_MSG })
  checkInStart?: string;

  @ApiPropertyOptional({ example: "10:00", description: "Latest punch that counts as a check-in. Empty = no limit." })
  @IsOptional()
  @Matches(OPTIONAL_TIME_RE, { message: TIME_MSG })
  checkInEnd?: string;

  @ApiPropertyOptional({ example: "16:00", description: "Earliest punch that counts as a check-out. Empty = no limit." })
  @IsOptional()
  @Matches(OPTIONAL_TIME_RE, { message: TIME_MSG })
  checkOutStart?: string;

  @ApiPropertyOptional({ example: "19:00", description: "Latest punch that counts as a check-out. Empty = no limit." })
  @IsOptional()
  @Matches(OPTIONAL_TIME_RE, { message: TIME_MSG })
  checkOutEnd?: string;

  @ApiProperty({ type: [String], description: "Break time ids attached to this time table" })
  @IsArray()
  @ArrayUnique()
  @IsUUID("all", { each: true })
  breakIds: string[];
}
export class UpdateTimeTableDto extends PartialType(CreateTimeTableDto) {}

// Step 3: Shift
export class CreateShiftDto {
  @ApiProperty({ example: "Morning Shift" })
  @IsString()
  @IsNotEmpty({ message: "Shift name is required" })
  @MinLength(2)
  @MaxLength(150)
  name: string;

  @ApiProperty()
  @IsUUID("all", { message: "Select a valid time table" })
  timeTableId: string;

  @ApiProperty({ enum: PERIOD_TYPES })
  @IsIn(PERIOD_TYPES, { message: "Period must be WEEKLY or DAILY" })
  periodType: PeriodType;

  @ApiPropertyOptional({ type: [Number], description: "WEEKLY only: week numbers 1 to 5" })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(5, { each: true })
  weeks?: number[];

  @ApiPropertyOptional({
    type: [Number],
    description: "DAILY only: weekdays 0 (Sunday) to 6 (Saturday)",
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  weekdays?: number[];
}
export class UpdateShiftDto extends PartialType(CreateShiftDto) {}

// Assignment: who works which shift, and from when
export const ASSIGN_TARGETS = ["DEPARTMENT", "GROUP", "EMPLOYEE"] as const;
export type AssignTarget = (typeof ASSIGN_TARGETS)[number];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MSG = "Date must be in YYYY-MM-DD format";

export class CreateAssignmentDto {
  @ApiProperty()
  @IsUUID("all", { message: "Select a valid shift" })
  shiftId: string;

  @ApiProperty({ enum: ASSIGN_TARGETS })
  @IsIn(ASSIGN_TARGETS, { message: "Target must be DEPARTMENT, GROUP or EMPLOYEE" })
  targetType: AssignTarget;

  @ApiProperty({
    type: [String],
    description: "Department, group or employee ids matching targetType. One assignment is saved for each.",
  })
  @IsArray()
  @ArrayMinSize(1, { message: "Select at least one target" })
  @ArrayMaxSize(100, { message: "Select at most 100 targets at a time" })
  @ArrayUnique()
  @IsUUID("all", { each: true, message: "Select valid targets" })
  targetIds: string[];

  @ApiProperty({ example: "2026-12-01" })
  @Matches(DATE_RE, { message: DATE_MSG })
  startDate: string;

  @ApiPropertyOptional({ example: "2026-12-31", description: "Leave empty for open ended" })
  @IsOptional()
  @Matches(DATE_RE, { message: DATE_MSG })
  endDate?: string | null;
}

/** 1-based page and page size for list endpoints. */
export class PageQueryDto {
  @ApiPropertyOptional({ description: "1-based page number (default 1)" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ description: "Rows per page (default 25, max 50)" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize: number = 25;
}

export class ListAssignmentsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: "Matches shift, department, group or employee name" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class EmployeeOptionsQueryDto {
  @ApiPropertyOptional({ description: "Matches employee name or code. Returns at most 20." })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: "How many to return (default 20, at most 300)." })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(300)
  limit?: number;
}

export class PreviewQueryDto extends PageQueryDto {
  @ApiProperty({ example: "2026-12-01" })
  @Matches(DATE_RE, { message: DATE_MSG })
  from: string;

  @ApiProperty({ example: "2026-12-31" })
  @Matches(DATE_RE, { message: DATE_MSG })
  to: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("all", { message: "Select a valid branch" })
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("all", { message: "Select a valid department" })
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("all", { message: "Select a valid employee" })
  employeeId?: string;

  @ApiPropertyOptional({ description: "Part of a name or employee code" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    description: "true: only people with a working day that has no shift, or two shifts that clash",
  })
  @IsOptional()
  @IsIn(["true", "false"])
  attention?: "true" | "false";
}

/** End (or reopen) an assignment: set the last day it applies, or null for open ended. */
export class EndAssignmentDto {
  @ApiPropertyOptional({ example: "2026-12-31", description: "Last day the assignment applies. Empty = open ended." })
  @IsOptional()
  @Matches(DATE_RE, { message: DATE_MSG })
  endDate?: string | null;
}

/** Move a target to another shift from a date: the old assignment ends the day before. */
export class ChangeAssignmentDto {
  @ApiProperty({ description: "The assignment that is ending" })
  @IsUUID("all", { message: "Select a valid assignment" })
  assignmentId: string;

  @ApiProperty({ description: "The shift to switch to" })
  @IsUUID("all", { message: "Select a valid shift" })
  shiftId: string;

  @ApiProperty({ example: "2026-12-01", description: "First day of the new shift (today or later)" })
  @Matches(DATE_RE, { message: DATE_MSG })
  effectiveDate: string;
}

export class RosterHistoryQueryDto {
  @ApiProperty()
  @IsUUID("all", { message: "Select a valid employee" })
  employeeId: string;

  @ApiProperty({ example: "2026-10-01" })
  @Matches(DATE_RE, { message: DATE_MSG })
  from: string;

  @ApiProperty({ example: "2026-10-31" })
  @Matches(DATE_RE, { message: DATE_MSG })
  to: string;
}

/** The signed-in employee's own shifts: just the dates (everything else is fixed to themselves). */
export class MyShiftsQueryDto {
  @ApiProperty({ example: "2026-11-09" })
  @Matches(DATE_RE, { message: DATE_MSG })
  from: string;

  @ApiProperty({ example: "2026-11-15" })
  @Matches(DATE_RE, { message: DATE_MSG })
  to: string;
}
