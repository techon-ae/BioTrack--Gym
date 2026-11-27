import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from "class-validator";
import { ACCESS_SCOPE_KINDS, Role, type AccessScopeKind } from "@biometric/shared";
import { Trimmed } from "../../../common/decorators/field.decorator";

/** Whose data an account sees: the kind, plus chosen branch / department / group ids. */
export class AccessDto {
  @ApiProperty({ enum: ACCESS_SCOPE_KINDS, example: "BRANCHES" })
  @IsIn(ACCESS_SCOPE_KINDS)
  kind: AccessScopeKind;

  @ApiPropertyOptional({ type: [String], description: "Branch, department or group ids for BRANCHES / DEPARTMENTS / GROUPS" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID("4", { each: true, message: "Every chosen item must be a valid id" })
  ids?: string[];
}

export class CreateCustomRoleDto {
  @ApiProperty({ example: "Shift Supervisor" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "Role name is required" })
  @MaxLength(60)
  name: string;

  @ApiPropertyOptional({ example: "Runs the night shift and approves its overtime" })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;

  @ApiPropertyOptional({
    description: "Start with the permissions of a built-in role (e.g. MANAGER) or of a custom role id",
    example: "MANAGER",
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  copyFrom?: string;
}

/** Name and description can change. */
export class UpdateCustomRoleDto {
  @ApiPropertyOptional({ example: "Night Shift Supervisor" })
  @Trimmed()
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

/** Give an existing account another role (built-in or custom) and/or other data access. */
export class ChangeUserRoleDto {
  @ApiProperty({ enum: Role, description: "Built-in role; ignored when customRoleId is set" })
  @IsEnum(Role)
  role: Role;

  @ApiPropertyOptional({ description: "Custom role to assign" })
  @IsOptional()
  @IsUUID("4")
  customRoleId?: string;

  @ApiPropertyOptional({ type: AccessDto, description: "Whose data the account sees (required with a custom role)" })
  @IsOptional()
  @ValidateNested()
  @Type(() => AccessDto)
  access?: AccessDto;

  @ApiPropertyOptional({ description: "Home branch (Branch Admin accounts need one)" })
  @IsOptional()
  @IsUUID("4")
  branchId?: string;

  @ApiPropertyOptional({ description: "Employee record to link (needed for own team / only themselves)" })
  @IsOptional()
  @IsUUID("4")
  employeeId?: string;
}
