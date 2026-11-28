import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMinSize, IsNumber, ValidateNested } from "class-validator";
import { MAX_OT_RATE, MAX_OT_ROUND_UNIT, MAX_RULE_MINUTES, OT_ROUND_MODES, WEEKEND_COLORS, HOLIDAY_APPLIES_TO, type HolidayAppliesTo } from "@biometric/shared";
import { Trimmed } from "../../../common/decorators/field.decorator";

/** One kind of overtime split into levels: level 1 to `level1UpTo` minutes, level 2 to `level2UpTo`, then level 3. */
export class OtLevelRuleDto {
  @ApiPropertyOptional({ nullable: true, example: 120 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_RULE_MINUTES)
  level1UpTo?: number | null;

  @ApiPropertyOptional({ nullable: true, example: 240 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_RULE_MINUTES)
  level2UpTo?: number | null;

  @ApiProperty({ example: [1.25, 1.5, 2], description: "Pay rate of levels 1, 2 and 3" })
  @IsArray()
  @ArrayMinSize(3)
  @ArrayMaxSize(3)
  @IsNumber({ maxDecimalPlaces: 2 }, { each: true })
  @Min(0, { each: true })
  @Max(MAX_OT_RATE, { each: true })
  rates: number[];
}

export class OtLevelsDto {
  @ApiPropertyOptional({ type: OtLevelRuleDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => OtLevelRuleDto)
  workday?: OtLevelRuleDto;

  @ApiPropertyOptional({ type: OtLevelRuleDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => OtLevelRuleDto)
  weekend?: OtLevelRuleDto;

  @ApiPropertyOptional({ type: OtLevelRuleDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => OtLevelRuleDto)
  holiday?: OtLevelRuleDto;

  @ApiPropertyOptional({ type: OtLevelRuleDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => OtLevelRuleDto)
  weekly?: OtLevelRuleDto;
}

const OVERTIME_MODES = ["DISABLED", "APPROVAL", "AUTO"] as const;
const MISSING_CHECKOUT = ["INCOMPLETE", "ABSENT"] as const;
const PUNCH_PAIRING = ["FIRST_LAST", "EVERY_PAIR"] as const;
const ALERT_FREQUENCIES = ["NONE", "DAILY", "WEEKLY", "MONTHLY"] as const;
const WEB_PUNCH = ["OFF", "BRANCH_AREA", "ANYWHERE"] as const;
const SCOPED = ["DEPARTMENT", "GROUP", "EMPLOYEE"] as const;
const SCOPES = ["GLOBAL", ...SCOPED] as const;
const COLOR_VALUES = WEEKEND_COLORS.map((c) => c.value);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MSG = "Dates must be in YYYY-MM-DD format";

/**
 * Every setting of a rule set. A save always sends the full set: a number left
 * out or sent as null clears that value (for example "no late rule").
 */
export class RuleSettingsDto {
  @ApiProperty({ example: "Factory rules" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "Rule set name is required" })
  @MaxLength(150)
  name: string;

  @ApiProperty({ example: [5, 6], description: "Weekdays 0 (Sunday) to 6 (Saturday). Empty means no weekend." })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  weekendDays: number[];

  @ApiPropertyOptional({ example: "#cbd5e1", nullable: true })
  @IsOptional()
  @IsIn(COLOR_VALUES, { message: "Pick one of the listed weekend colours" })
  weekendColor?: string | null;

  @ApiProperty({ enum: OVERTIME_MODES })
  @IsIn(OVERTIME_MODES)
  overtimeMode: (typeof OVERTIME_MODES)[number];

  @ApiProperty()
  @IsBoolean()
  compensateEnabled: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  workdayOtEnabled?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RULE_MINUTES)
  workdayOtMinMinutes?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RULE_MINUTES)
  workdayOtMaxMinutes?: number | null;

  @ApiProperty()
  @IsBoolean()
  weekendOtEnabled: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RULE_MINUTES)
  weekendOtMinMinutes?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RULE_MINUTES)
  weekendOtMaxMinutes?: number | null;

  @ApiProperty()
  @IsBoolean()
  holidayOtEnabled: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RULE_MINUTES)
  holidayOtMinMinutes?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RULE_MINUTES)
  holidayOtMaxMinutes?: number | null;

  @ApiProperty()
  @IsBoolean()
  weeklyOtEnabled: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RULE_MINUTES)
  weeklyOtMinMinutes?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RULE_MINUTES)
  weeklyOtMaxMinutes?: number | null;

  @ApiPropertyOptional({ nullable: true, example: 15, description: "Round overtime to this many minutes. Empty: no rounding." })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_OT_ROUND_UNIT)
  otRoundUnit?: number | null;

  @ApiPropertyOptional({ enum: OT_ROUND_MODES, description: "Default DOWN" })
  @IsOptional()
  @IsIn(OT_ROUND_MODES)
  otRoundMode?: (typeof OT_ROUND_MODES)[number];

  @ApiPropertyOptional({ type: OtLevelsDto, description: "Overtime levels and pay rates per kind; kinds left out have one level at rate 1" })
  @IsOptional()
  @ValidateNested()
  @Type(() => OtLevelsDto)
  otLevels?: OtLevelsDto;

  @ApiPropertyOptional({ nullable: true, example: 30 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RULE_MINUTES)
  lateHalfDayFromMin?: number | null;

  @ApiPropertyOptional({ nullable: true, example: 120 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RULE_MINUTES)
  lateFullDayFromMin?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RULE_MINUTES)
  earlyHalfDayFromMin?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RULE_MINUTES)
  earlyFullDayFromMin?: number | null;

  @ApiPropertyOptional({ example: 10, description: "Minutes of lateness forgiven (counted as 0). Default 0." })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RULE_MINUTES)
  lateGraceMinutes?: number;

  @ApiPropertyOptional({ example: 5, description: "Minutes of early leaving forgiven. Default 0." })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RULE_MINUTES)
  earlyGraceMinutes?: number;

  @ApiProperty({ enum: MISSING_CHECKOUT })
  @IsIn(MISSING_CHECKOUT)
  missingCheckoutResult: (typeof MISSING_CHECKOUT)[number];

  @ApiPropertyOptional({ enum: PUNCH_PAIRING, description: "How worked time is read from punches. Default FIRST_LAST." })
  @IsOptional()
  @IsIn(PUNCH_PAIRING)
  punchPairing?: (typeof PUNCH_PAIRING)[number];

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  alertLateLimit?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  alertEarlyLeaveLimit?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  alertAbsenceLimit?: number | null;

  @ApiProperty({ enum: ALERT_FREQUENCIES })
  @IsIn(ALERT_FREQUENCIES)
  alertFrequency: (typeof ALERT_FREQUENCIES)[number];

  @ApiPropertyOptional({ nullable: true, description: "WEEKLY alerts: 0 (Sunday) to 6 (Saturday)" })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  alertWeekday?: number | null;

  @ApiPropertyOptional({ nullable: true, description: "MONTHLY alerts: 1 to 31" })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  alertMonthDay?: number | null;

  @ApiPropertyOptional({ enum: WEB_PUNCH, description: "Punching from the app. Default OFF." })
  @IsOptional()
  @IsIn(WEB_PUNCH)
  webPunch?: (typeof WEB_PUNCH)[number];

  @ApiPropertyOptional({ type: [String], description: "DEPARTMENT rule sets only: the departments it covers" })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(500)
  @IsUUID("4", { each: true, message: "Select valid departments" })
  departmentIds?: string[];

  @ApiPropertyOptional({ type: [String], description: "EMPLOYEE (personal) rule sets only: the people it covers" })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(500)
  @IsUUID("all", { each: true, message: "Select valid employees" })
  employeeIds?: string[];
}

export class UpdateRuleSetDto extends RuleSettingsDto {}

export class CreateRuleSetDto extends RuleSettingsDto {
  @ApiProperty({ enum: SCOPED, description: "The GLOBAL rule set is created with the company" })
  @IsIn(SCOPED, { message: "Only department, group and personal rule sets can be added" })
  scope: (typeof SCOPED)[number];

  @ApiPropertyOptional({ description: "GROUP rule sets only: the employee group" })
  @IsOptional()
  @IsUUID("4", { message: "Select a valid group" })
  employeeGroupId?: string;
}

export class SetRuleSetActiveDto {
  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}

export class ListRuleSetsQueryDto {
  @ApiPropertyOptional({ enum: SCOPES })
  @IsOptional()
  @IsIn(SCOPES)
  scope?: (typeof SCOPES)[number];
}

export class RulePersonOptionsQueryDto {
  @ApiPropertyOptional({ description: "Part of a name or employee code. Returns at most 20." })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ description: "How many to return (default 20, at most 300)" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(300)
  limit?: number;
}

export class HolidayDto {
  @ApiProperty({ example: "Eid al-Fitr" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "Holiday name is required" })
  @MaxLength(150)
  name: string;

  @ApiProperty({ example: "2026-03-20" })
  @Matches(DATE_RE, { message: DATE_MSG })
  @IsISO8601({ strict: true }, { message: "Start date is not a real date" })
  startDate: string;

  @ApiProperty({ example: "2026-03-23" })
  @Matches(DATE_RE, { message: DATE_MSG })
  @IsISO8601({ strict: true }, { message: "End date is not a real date" })
  endDate: string;

  @ApiProperty({ enum: HOLIDAY_APPLIES_TO, example: "ALL" })
  @IsIn(HOLIDAY_APPLIES_TO, { message: "Say who the holiday is for: everyone, departments, groups or employees" })
  appliesTo: HolidayAppliesTo;

  @ApiPropertyOptional({ type: [String], description: "Department, group or employee ids; needed unless it is for everyone" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2000)
  @IsUUID("4", { each: true, message: "Every chosen item must be a valid id" })
  targetIds?: string[];
}
