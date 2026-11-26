import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = "Use a date like 2026-11-10.";

export class ReportQueryDto {
  @ApiProperty({ example: "2026-11-01", description: "First day. A monthly report uses the whole month of this date." })
  @Matches(DATE, { message: DATE_MESSAGE })
  from: string;

  @ApiProperty({ example: "2026-11-30" })
  @Matches(DATE, { message: DATE_MESSAGE })
  to: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  departmentId?: string;

  @ApiPropertyOptional({ description: "Only people in this employee group" })
  @IsOptional()
  @IsUUID("4")
  groupId?: string;

  @ApiPropertyOptional({ description: "One employee (reports about a single person)" })
  @IsOptional()
  @IsUUID("4")
  employeeId?: string;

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

  @ApiPropertyOptional({ default: 50, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;
}

export const EXPORT_FORMATS = ["csv", "xlsx", "pdf"] as const;

export class ExportReportQueryDto extends ReportQueryDto {
  @ApiPropertyOptional({ enum: EXPORT_FORMATS, default: "csv" })
  @IsOptional()
  @IsIn(EXPORT_FORMATS)
  format?: (typeof EXPORT_FORMATS)[number];

  @ApiPropertyOptional({ example: "branch,department", description: "Column keys to leave out of the file, comma separated" })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  hide?: string;
}
