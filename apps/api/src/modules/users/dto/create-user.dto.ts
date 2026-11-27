import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsString,
  IsNotEmpty,
  MinLength,
  MaxLength,
  IsEmail,
  IsOptional,
  IsEnum,
  IsBoolean,
  IsUUID,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import { Role } from "@biometric/shared";
import { AccessDto } from "./custom-role.dto";

export class CreateUserDto {
  @ApiProperty({ example: "john.manager@mphasis.com", description: "The email the person signs in with" })
  @IsEmail({}, { message: "Enter a valid email address" })
  @MaxLength(200)
  email!: string;

  @ApiProperty({
    example: "TempPass@123",
    description: "Initial user login password (minimum 6 characters)",
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  password!: string;

  @ApiProperty({
    enum: Role,
    example: Role.BRANCH_ADMIN,
    description: "Role governing portal access boundaries (Area B)",
  })
  @IsEnum(Role)
  role!: Role;

  @ApiPropertyOptional({
    example: "b-ad",
    description: "Target branch ID if role is BRANCH_ADMIN",
  })
  @IsOptional()
  @IsString()
  branchId?: string;

  @ApiPropertyOptional({
    example: "emp-1",
    description: "Linked employee ID if role is EMPLOYEE (self-service portal)",
  })
  @IsOptional()
  @IsString()
  employeeId?: string;

  @ApiPropertyOptional({ description: "Custom role to assign (needs `access`)" })
  @IsOptional()
  @IsUUID("4")
  customRoleId?: string;

  @ApiPropertyOptional({ type: AccessDto, description: "Whose data the account sees; defaults to the role's usual reach" })
  @IsOptional()
  @ValidateNested()
  @Type(() => AccessDto)
  access?: AccessDto;
}

export class UpdateUserStatusDto {
  @ApiProperty({
    example: true,
    description: "Whether account is allowed to log in",
  })
  @IsBoolean({ message: "isActive must be true or false" })
  isActive!: boolean;
}

