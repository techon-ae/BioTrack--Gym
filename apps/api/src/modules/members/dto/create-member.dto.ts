import { IsDay } from "../../../common/decorators/field.decorator";
import {
  IsNotEmpty,
  IsString,
  IsUUID,
  IsOptional,
  IsEmail,
  ValidateIf,
  MaxLength,
  IsEnum,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { MemberProfileDto } from "./member-profile.dto";
import { Trimmed } from "../../../common/decorators/field.decorator";

export enum MemberStatusInput {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
  TERMINATED = "TERMINATED",
}

export class CreateMemberDto extends MemberProfileDto {
  @ApiPropertyOptional({ example: "EMP-00101", description: "Unique member number. Left out, the gym auto-number rule makes it when that is on." })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  memberCode?: string;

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

  @ApiPropertyOptional({ example: "f1a23456-7890-4abc-def1-234567890abc", description: "Department UUID. Empty: the branch's Unassigned department." })
  @IsOptional()
  @IsUUID("all", { message: "departmentId must be a valid UUID" })
  departmentId?: string;

  @ApiPropertyOptional({ example: "e2b34567-8901-4bcd-ef12-345678901def", description: "Designation UUID" })
  @IsOptional()
  @IsUUID("all", { message: "designationId must be a valid UUID" })
  designationId?: string;

  @ApiPropertyOptional({ example: "2026-01-15", description: "Join date (YYYY-MM-DD)" })
  @IsOptional()
  @IsDay({ message: "joinDate must be in format YYYY-MM-DD" })
  joinDate?: string;

  @ApiPropertyOptional({ enum: MemberStatusInput, default: MemberStatusInput.ACTIVE })
  @IsOptional()
  @IsEnum(MemberStatusInput)
  status?: MemberStatusInput;
}

