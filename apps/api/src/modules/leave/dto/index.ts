import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { MAX_LEAVE_DAYS_PER_YEAR, MAX_LEAVE_TYPE_LENGTH } from "@biometric/shared";
import { Trimmed } from "../../../common/decorators/field.decorator";

export class LeavePolicyItemDto {
  @ApiProperty({ example: "ANNUAL", description: "A built-in code or a company leave type name" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_LEAVE_TYPE_LENGTH)
  leaveType: string;

  @ApiPropertyOptional({ nullable: true, example: 30, description: "Days per year, in half days. Null: no allowance (not limited)." })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(MAX_LEAVE_DAYS_PER_YEAR)
  daysPerYear?: number | null;

  @ApiPropertyOptional({ example: true, description: "Whether days of this type are paid. Left out: unchanged." })
  @IsOptional()
  @IsBoolean()
  isPaid?: boolean;
}

export class SaveLeavePoliciesDto {
  @ApiProperty({ type: [LeavePolicyItemDto] })
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => LeavePolicyItemDto)
  items: LeavePolicyItemDto[];
}

export class CreateLeaveTypeDto {
  @ApiProperty({ example: "Hajj leave" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "Enter a name" })
  @MaxLength(MAX_LEAVE_TYPE_LENGTH)
  name: string;
}

export class UpdateLeaveTypeDto {
  @ApiProperty({ description: "Off: it cannot be picked for new leave" })
  @IsBoolean()
  isActive: boolean;
}

export class LeaveBalanceQueryDto {
  @ApiPropertyOptional({ example: 2026, description: "Calendar year. Default: this year." })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;

  @ApiPropertyOptional({ description: "Employee name or code contains this text" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  departmentId?: string;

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

export class CreateLeaveAdjustmentDto {
  @ApiProperty()
  @IsUUID("all")
  employeeId: string;

  @ApiProperty({ example: "ANNUAL", description: "A built-in code or a company leave type name" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_LEAVE_TYPE_LENGTH)
  leaveType: string;

  @ApiProperty({ example: 2026 })
  @IsInt()
  @Min(2000)
  @Max(2100)
  year: number;

  @ApiProperty({ example: 2.5, description: "Days to add (negative takes away), in half days" })
  @IsNumber({ maxDecimalPlaces: 1 })
  days: number;

  @ApiProperty({ example: "Carried over from last year" })
  @IsString()
  @IsNotEmpty({ message: "Enter the reason" })
  @MaxLength(500)
  reason: string;
}
