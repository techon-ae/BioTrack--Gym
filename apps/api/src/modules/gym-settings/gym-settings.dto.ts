import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { MAX_TEMPLATE_LENGTH } from "@biometric/shared";

/** Letters, digits, dash and underscore only: the prefix is also used inside a database pattern. */
const PREFIX = /^[A-Za-z0-9_-]{0,10}$/;

export class GymRulesDto {
  @ApiProperty({ description: "May memberships be stopped (frozen)?" })
  @IsBoolean()
  allowStop: boolean;

  @ApiPropertyOptional({ nullable: true, description: "Staff may change or cancel a membership only this many days after the sale. Empty = no limit. A Company Admin is never limited." })
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(0)
  @Max(365)
  employeeEditDays: number | null;

  @ApiProperty() @IsBoolean() autoMemberCode: boolean;

  @ApiProperty({ example: "GYM-" })
  @IsString()
  @Matches(PREFIX, { message: "The prefix can have up to 10 letters, digits, dashes or underscores" })
  memberCodePrefix: string;

  @ApiProperty() @IsBoolean() autoCardNo: boolean;
  @ApiProperty() @IsBoolean() requireMobile: boolean;
  @ApiProperty() @IsBoolean() uniqueMobile: boolean;
  @ApiProperty() @IsBoolean() requireReferenceNo: boolean;
  @ApiProperty() @IsBoolean() uniqueReferenceNo: boolean;
}

export class WhatsAppSettingsDto {
  @ApiProperty() @IsBoolean() enabled: boolean;

  @ApiProperty({ example: "https://gateway.example.com/send", description: "The gateway address. Each message is sent to it as a JSON POST." })
  @IsString()
  @MaxLength(500)
  apiUrl: string;

  @ApiPropertyOptional({ description: "Left out = keep the saved key; an empty text removes it." })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  apiKey?: string;

  @ApiProperty({ example: "971", description: "Calling code without +" })
  @IsString()
  countryCode: string;

  @ApiProperty({ example: [7, 3], description: "Days before the end date a reminder goes out: one message on each (1 to 5 different days, 0 to 30)" })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(30, { each: true })
  remindDays: number[];

  @ApiProperty({ example: "09:00" }) @IsString() remindTime: string;

  @ApiProperty({ description: "Send the membership-ending reminders" }) @IsBoolean() sendReminders: boolean;
  @ApiProperty({ description: "Send the balance reminder to members who owe money" }) @IsBoolean() sendBalance: boolean;
  @ApiProperty({ description: "Send the message the day after a membership ended" }) @IsBoolean() sendRenewal: boolean;
  @ApiProperty({ description: "Send the daily report to the manager (needs a manager number)" }) @IsBoolean() sendDailyReport: boolean;

  @ApiProperty() @IsString() @MaxLength(MAX_TEMPLATE_LENGTH) reminderTemplate: string;
  @ApiProperty() @IsString() @MaxLength(MAX_TEMPLATE_LENGTH) balanceTemplate: string;
  @ApiProperty() @IsString() @MaxLength(MAX_TEMPLATE_LENGTH) renewalTemplate: string;

  @ApiPropertyOptional({ description: "Gets the daily report. Empty = no report." })
  @IsString()
  @MaxLength(40)
  managerPhone: string;

  @ApiProperty({ example: "21:00" }) @IsString() dailyReportTime: string;
}

export class WhatsAppLogQueryDto {
  @ApiPropertyOptional({ enum: ["PENDING", "SENT", "FAILED"] }) @IsOptional() @IsIn(["PENDING", "SENT", "FAILED"]) status?: "PENDING" | "SENT" | "FAILED";
  @ApiPropertyOptional({ enum: ["REMINDER", "BALANCE", "RENEWAL", "DAILY_REPORT"] }) @IsOptional() @IsIn(["REMINDER", "BALANCE", "RENEWAL", "DAILY_REPORT"]) kind?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}
