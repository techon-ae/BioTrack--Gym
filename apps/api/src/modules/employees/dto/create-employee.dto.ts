import {
  IsNotEmpty,
  IsString,
  IsUUID,
  IsOptional,
  IsEmail,
  ValidateIf,
  MaxLength,
  IsEnum,
  Matches,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { EmployeeProfileDto } from "./employee-profile.dto";
import { Trimmed } from "../../../common/decorators/field.decorator";

export enum EmployeeStatusInput {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
  TERMINATED = "TERMINATED",
}

export class CreateEmployeeDto extends EmployeeProfileDto {
  @ApiProperty({ example: "EMP-00101", description: "Unique employee identification code" })
  @IsString()
  @IsNotEmpty({ message: "Employee code is required" })
  @MaxLength(50)
  employeeCode: string;

  @ApiProperty({ example: "1001", description: "User ID, also the ID on the biometric machine (1-20 chars)" })
  @IsString()
  @IsNotEmpty({ message: "User ID is required" })
  @MaxLength(20)
  devicePin: string;

  @ApiProperty({ example: "Sarah", description: "First name" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "First name is required" })
  @MaxLength(100)
  firstName: string;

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

  @ApiProperty({ example: "d9e843c0-3f95-46aa-b2b7-a36c530e1234", description: "Branch UUID" })
  @IsUUID("all", { message: "branchId must be a valid UUID" })
  @IsNotEmpty({ message: "Branch ID is required" })
  branchId: string;

  @ApiProperty({ example: "f1a23456-7890-4abc-def1-234567890abc", description: "Department UUID" })
  @IsUUID("all", { message: "departmentId must be a valid UUID" })
  @IsNotEmpty({ message: "Department ID is required" })
  departmentId: string;

  @ApiPropertyOptional({ example: "e2b34567-8901-4bcd-ef12-345678901def", description: "Designation UUID" })
  @IsOptional()
  @IsUUID("all", { message: "designationId must be a valid UUID" })
  designationId?: string;

  @ApiPropertyOptional({ example: "2026-01-15", description: "Join date (YYYY-MM-DD)" })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "joinDate must be in format YYYY-MM-DD" })
  joinDate?: string;

  @ApiPropertyOptional({ enum: EmployeeStatusInput, default: EmployeeStatusInput.ACTIVE })
  @IsOptional()
  @IsEnum(EmployeeStatusInput)
  status?: EmployeeStatusInput;
}

