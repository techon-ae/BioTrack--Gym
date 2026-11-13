import { Type } from "class-transformer";
import { IsBoolean, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class ListPinsQueryDto {
  @ApiPropertyOptional({ description: "Part of a name, employee code or PIN" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  branchId?: string;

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

export class CheckPinQueryDto {
  @ApiProperty({ example: "1050" })
  @IsString()
  @MaxLength(40)
  pin: string;

  @ApiPropertyOptional({ description: "The person who would get it (left out when adding someone)" })
  @IsOptional()
  @IsUUID("4")
  employeeId?: string;

  @ApiPropertyOptional({ description: "Branch of a person being added, for machine warnings" })
  @IsOptional()
  @IsUUID("4")
  branchId?: string;
}

export class ChangePinDto {
  @ApiProperty({ example: "1050" })
  @IsString()
  @MaxLength(40)
  devicePin: string;
}

export class AssignUnknownPinDto {
  @ApiProperty({ example: "1050" })
  @IsString()
  @MaxLength(40)
  pin: string;

  @ApiProperty()
  @IsUUID("4")
  employeeId: string;
}

export class SetMachineSyncDto {
  @ApiProperty({ description: "Send the branch's employees to this machine" })
  @IsBoolean()
  syncUsers: boolean;
}
