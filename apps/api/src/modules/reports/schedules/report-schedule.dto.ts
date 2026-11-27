import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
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
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  MAX_SCHEDULE_EMAILS,
  SCHEDULE_DESTINATIONS,
  SCHEDULE_FORMATS,
  SCHEDULE_FREQUENCIES,
  SCHEDULE_PERIODS,
  type ScheduleDestination,
  type ScheduleFormat,
  type ScheduleFrequency,
  type SchedulePeriod,
} from "@biometric/shared";

/** The whole schedule, used to add one and to change one. */
export class ReportScheduleDto {
  @ApiProperty({ example: "Daily late list" })
  @IsString()
  @IsNotEmpty({ message: "Give the schedule a name" })
  @MaxLength(80)
  name: string;

  @ApiProperty({ example: "daily_late_in" })
  @IsString()
  @MaxLength(40)
  reportKind: string;

  @ApiProperty({ enum: SCHEDULE_FORMATS })
  @IsIn(SCHEDULE_FORMATS)
  format: ScheduleFormat;

  @ApiProperty({ enum: SCHEDULE_FREQUENCIES })
  @IsIn(SCHEDULE_FREQUENCIES)
  frequency: ScheduleFrequency;

  @ApiPropertyOptional({ description: "0 = Sunday (weekly)" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(6)
  weekday?: number | null;

  @ApiPropertyOptional({ description: "1 to 31 (monthly)" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(31)
  monthDay?: number | null;

  @ApiProperty({ example: "08:00", description: "Company time" })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: "Use a time like 08:00" })
  sendTime: string;

  @ApiProperty({ enum: SCHEDULE_PERIODS })
  @IsIn(SCHEDULE_PERIODS)
  period: SchedulePeriod;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  branchId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  departmentId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  groupId?: string | null;

  @ApiPropertyOptional({ type: [String], description: "Column keys to leave out" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  hiddenColumns?: string[];

  @ApiProperty({ enum: SCHEDULE_DESTINATIONS })
  @IsIn(SCHEDULE_DESTINATIONS)
  destination: ScheduleDestination;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_SCHEDULE_EMAILS)
  @IsEmail({}, { each: true, message: "Each recipient must be an email address" })
  emails?: string[];

  @ApiPropertyOptional({ example: "files.example.com" })
  @IsOptional()
  @IsString()
  @MaxLength(253)
  @Matches(/^[A-Za-z0-9.:_-]*$/, { message: "Enter the server name or address only, without ftp:// or a folder" })
  host?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  port?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Matches(/^[^\r\n]*$/)
  username?: string | null;

  @ApiPropertyOptional({ description: "Left out when changing a schedule: the saved password is kept" })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(/^[^\r\n]*$/)
  password?: string;

  @ApiPropertyOptional({ example: "/reports" })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  @Matches(/^(?!.*(^|\/)\.\.(\/|$))[^\r\n\0]*$/, { message: "The folder cannot contain .. or line breaks" })
  directory?: string | null;

  @ApiPropertyOptional({ default: true, description: "FTP over TLS" })
  @IsOptional()
  @IsBoolean()
  ftpSecure?: boolean;
}

export class ReportScheduleActiveDto {
  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}
