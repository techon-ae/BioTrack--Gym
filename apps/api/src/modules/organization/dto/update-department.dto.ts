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
    description: "Member UUID assigned as HOD (must belong to this department)",
  })
  @IsUUID("4", { message: "Invalid HOD member UUID" })
  @IsOptional()
  hodMemberId?: string | null;

  @ApiPropertyOptional({ description: "Move the department to another branch. Only allowed while it has no members." })
  @IsUUID("4", { message: "Invalid branch UUID" })
  @IsOptional()
  branchId?: string;
}

