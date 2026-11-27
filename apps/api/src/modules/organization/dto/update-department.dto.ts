import { IsOptional, IsString, IsUUID, MaxLength, MinLength, IsNotEmpty } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { Trimmed } from "../../../common/decorators/field.decorator";

export class UpdateDepartmentDto {
  @ApiPropertyOptional({ example: "Cyber & Cloud Infrastructure" })
  @Trimmed()
  @IsNotEmpty({ message: "Name cannot be empty" })
  @IsString()
  @IsOptional()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({
    example: "550e8400-e29b-41d4-a716-446655440003",
    description: "Employee UUID assigned as HOD (must belong to this department)",
  })
  @IsUUID("4", { message: "Invalid HOD employee UUID" })
  @IsOptional()
  hodEmployeeId?: string | null;

  @ApiPropertyOptional({ description: "Move the department to another branch. Only allowed while it has no employees." })
  @IsUUID("4", { message: "Invalid branch UUID" })
  @IsOptional()
  branchId?: string;
}

