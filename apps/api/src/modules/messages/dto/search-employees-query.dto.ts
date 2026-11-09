import { IsOptional, IsString, IsUUID, MaxLength } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

/** Filters for the private-message employee picker. */
export class SearchEmployeesQueryDto {
  @ApiPropertyOptional({ description: "Matches name or employee code" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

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
  designationId?: string;
}
