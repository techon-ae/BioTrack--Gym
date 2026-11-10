import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsEnum, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";
import { CUSTOM_ROLE_BASES, Role, type CustomRoleBase } from "@biometric/shared";

export class CreateCustomRoleDto {
  @ApiProperty({ example: "Shift Supervisor" })
  @IsString()
  @IsNotEmpty({ message: "Role name is required" })
  @MaxLength(60)
  name: string;

  @ApiProperty({
    enum: CUSTOM_ROLE_BASES,
    description: "Reach: HR_ADMIN = whole company, BRANCH_ADMIN = one branch, MANAGER = own department, EMPLOYEE = only themselves",
  })
  @IsIn(CUSTOM_ROLE_BASES)
  baseRole: CustomRoleBase;

  @ApiPropertyOptional({ example: "Runs the night shift and approves its overtime" })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;
}

/** Name and description can change; the reach (base) cannot. */
export class UpdateCustomRoleDto {
  @ApiPropertyOptional({ example: "Night Shift Supervisor" })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: "Role name cannot be empty" })
  @MaxLength(60)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;
}

/** Give an existing account another role (built-in or custom). */
export class ChangeUserRoleDto {
  @ApiProperty({ enum: Role, description: "Built-in role, or the base of the custom role" })
  @IsEnum(Role)
  role: Role;

  @ApiPropertyOptional({ description: "Custom role to assign (its base wins over `role`)" })
  @IsOptional()
  @IsUUID("4")
  customRoleId?: string;

  @ApiPropertyOptional({ description: "Branch, needed when the new reach is one branch" })
  @IsOptional()
  @IsUUID("4")
  branchId?: string;

  @ApiPropertyOptional({ description: "Employee record, needed when the new reach is only themselves" })
  @IsOptional()
  @IsUUID("4")
  employeeId?: string;
}
