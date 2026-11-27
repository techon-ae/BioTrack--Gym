import { IsString, IsUUID, IsOptional, IsEmail, ValidateIf, MaxLength, IsEnum, Matches, IsNotEmpty } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { EmployeeStatusInput } from "./create-employee.dto";
import { EmployeeProfileDto } from "./employee-profile.dto";
import { Trimmed, Omittable } from "../../../common/decorators/field.decorator";

export class UpdateEmployeeDto extends EmployeeProfileDto {
  @ApiPropertyOptional({ example: "Sarah", description: "First name" })
  @Trimmed()
  @IsNotEmpty({ message: "First name cannot be empty" })
  @Omittable()
  @IsString()
  @MaxLength(100)
  firstName?: string;

  @ApiPropertyOptional({ example: "Connor", description: "Last name" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastName?: string;

  @ApiPropertyOptional({ example: "sarah.connor@mphasis.com", description: "Work email" })
  @IsOptional()
  // An empty box means "no email" (the form sends an empty string), not a bad one.
  @ValidateIf((_, value) => value !== "")
  @IsEmail({}, { message: "Invalid email format" })
  @MaxLength(200)
  email?: string;

  @ApiPropertyOptional({ example: "+91 98765 43210", description: "Phone number" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @ApiPropertyOptional({ example: "d9e843c0-3f95-46aa-b2b7-a36c530e1234", description: "New Branch UUID for transfer" })
  @IsOptional()
  @IsUUID("all", { message: "branchId must be a valid UUID" })
  branchId?: string;

  @ApiPropertyOptional({ example: "f1a23456-7890-4abc-def1-234567890abc", description: "New Department UUID for transfer" })
  @IsOptional()
  @IsUUID("all", { message: "departmentId must be a valid UUID" })
  departmentId?: string;

  @ApiPropertyOptional({ example: "e2b34567-8901-4bcd-ef12-345678901def", description: "Designation UUID" })
  @IsOptional()
  @IsUUID("all", { message: "designationId must be a valid UUID" })
  designationId?: string | null;

  @ApiPropertyOptional({ example: "2026-01-15", description: "Join date (YYYY-MM-DD)" })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "joinDate must be in format YYYY-MM-DD" })
  joinDate?: string;

  @ApiPropertyOptional({ example: "2026-11-30", description: "End date for termination (YYYY-MM-DD)" })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "endDate must be in format YYYY-MM-DD" })
  endDate?: string | null;

  @ApiPropertyOptional({ enum: EmployeeStatusInput })
  @IsOptional()
  @IsEnum(EmployeeStatusInput)
  status?: EmployeeStatusInput;
}

