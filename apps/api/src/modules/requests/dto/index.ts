import { Type } from "class-transformer";
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, IsISO8601 } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { MANUAL_PUNCH_STATES, MAX_LEAVE_TYPE_LENGTH, MAX_REASON_LENGTH, type PunchState, type RequestType } from "@biometric/shared";

const TYPES = ["MANUAL_LOG", "LEAVE", "OVERTIME", "TRAINING", "SHIFT_CHANGE"] as const;
const STATUSES = ["PENDING", "APPROVED", "REJECTED", "REVOKED", "ALL"] as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/**
 * One request. Only the fields of its type are used: a manual log takes punchTime and
 * punchState, leave takes startDate and endDate, overtime and training take startAt
 * and endAt. Times are the employee's branch wall-clock time.
 */
export class CreateOwnRequestDto {
  @ApiProperty({ enum: TYPES })
  @IsIn(TYPES)
  type: RequestType;

  @ApiPropertyOptional({ example: "2026-11-09T19:00", description: "Manual log: local date and time" })
  @IsOptional()
  @Matches(DATE_TIME_RE, { message: "punchTime must be YYYY-MM-DDTHH:mm" })
  punchTime?: string;

  @ApiPropertyOptional({ enum: MANUAL_PUNCH_STATES })
  @IsOptional()
  @IsIn(MANUAL_PUNCH_STATES)
  punchState?: PunchState;

  @ApiPropertyOptional({ example: "2026-11-10", description: "Leave: first day" })
  @IsOptional()
  @Matches(DATE_RE, { message: "startDate must be YYYY-MM-DD" })
  startDate?: string;

  @ApiPropertyOptional({ example: "2026-11-12", description: "Leave: last day (included)" })
  @IsOptional()
  @Matches(DATE_RE, { message: "endDate must be YYYY-MM-DD" })
  endDate?: string;

  @ApiPropertyOptional({ description: "Leave: a built-in code or a company leave type name" })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_LEAVE_TYPE_LENGTH)
  leaveType?: string;

  @ApiPropertyOptional({ example: "2026-11-09T17:00", description: "Overtime and training: local start" })
  @IsOptional()
  @Matches(DATE_TIME_RE, { message: "startAt must be YYYY-MM-DDTHH:mm" })
  startAt?: string;

  @ApiPropertyOptional({ example: "2026-11-09T19:00", description: "Overtime and training: local end" })
  @IsOptional()
  @Matches(DATE_TIME_RE, { message: "endAt must be YYYY-MM-DDTHH:mm" })
  endAt?: string;

  @ApiPropertyOptional({ example: "Forgot to punch out" })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_REASON_LENGTH)
  reason?: string;

  @ApiPropertyOptional({ description: "Shift change: the shift asked for" })
  @IsOptional()
  @IsUUID("4", { message: "Choose a valid shift" })
  shiftId?: string;
}

/** A request added for someone by a manager or admin. */
export class CreateRequestDto extends CreateOwnRequestDto {
  @ApiProperty({ description: "The employee the request is for" })
  @IsUUID("4", { message: "employeeId must be a valid id" })
  employeeId: string;

  @ApiPropertyOptional({ description: "Approve at once (needs the approve right)" })
  @IsOptional()
  @IsBoolean()
  autoApprove?: boolean;
}

export class DecisionDto {
  @ApiPropertyOptional({ example: "Confirmed with the shift lead" })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_REASON_LENGTH)
  note?: string;
}

/** Only the settings sent are changed. */
export class ApprovalSettingsDto {
  @ApiPropertyOptional({ description: "Manager first, then HR. Off: one approval decides." })
  @IsOptional()
  @IsBoolean()
  twoStepApproval?: boolean;

  @ApiPropertyOptional({ description: "Email approvers and employees about requests" })
  @IsOptional()
  @IsBoolean()
  requestEmails?: boolean;
}

export class ListRequestsQueryDto {
  @ApiPropertyOptional({ enum: TYPES })
  @IsOptional()
  @IsIn(TYPES)
  type?: RequestType;

  @ApiPropertyOptional({ enum: STATUSES, default: "PENDING" })
  @IsOptional()
  @IsIn(STATUSES)
  status?: (typeof STATUSES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  employeeId?: string;

  @ApiPropertyOptional({ description: "Leave only: which kind" })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_LEAVE_TYPE_LENGTH)
  leaveType?: string;

  @ApiPropertyOptional({ description: "Employee name or code contains this text" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ description: "YYYY-MM-DD: only requests that end after this day starts" })
  @IsOptional()
  @Matches(DATE_RE)
  @IsISO8601({ strict: true }, { message: "from is not a real date" })
  from?: string;

  @ApiPropertyOptional({ description: "YYYY-MM-DD: only requests that start before this day ends" })
  @IsOptional()
  @Matches(DATE_RE)
  @IsISO8601({ strict: true }, { message: "to is not a real date" })
  to?: string;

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
  @Max(100)
  pageSize?: number;
}
