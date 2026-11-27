import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, MinLength } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Trimmed } from "../../../common/decorators/field.decorator";

export class CreateDepartmentDto {
  @ApiProperty({ example: "Network Operations Center", description: "Department name" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "Department name is required" })
  @MinLength(2)
  @MaxLength(150)
  name: string;

  @ApiProperty({ example: "550e8400-e29b-41d4-a716-446655440000", description: "Parent branch UUID" })
  @IsUUID("4", { message: "Invalid branch UUID" })
  @IsNotEmpty({ message: "Branch selection is required" })
  branchId: string;

  @ApiPropertyOptional({
    example: null,
    description: "Employee UUID assigned as HOD (leave null initially)",
  })
  @IsUUID("4", { message: "Invalid HOD employee UUID" })
  @IsOptional()
  hodEmployeeId?: string | null;
}

