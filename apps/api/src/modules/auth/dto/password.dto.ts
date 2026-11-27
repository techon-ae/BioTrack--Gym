import { IsIn, IsNotEmpty, IsString, MaxLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { PASSWORD_LEVELS, type PasswordLevel } from "@biometric/shared";

// The strength rule itself depends on the company, so it is checked in the service.

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: "Enter your current password" })
  @MaxLength(200)
  currentPassword: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: "Enter a new password" })
  @MaxLength(200)
  newPassword: string;
}

export class SetPasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: "Enter a new password" })
  @MaxLength(200)
  newPassword: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: "mphasis-demo" })
  @IsString()
  @IsNotEmpty({ message: "Corporate ID is required" })
  @MaxLength(100)
  corporateId: string;

  @ApiProperty({ example: "sarah", description: "Username or email" })
  @IsString()
  @IsNotEmpty({ message: "Username or email is required" })
  @MaxLength(200)
  identifier: string;
}

export class ResetTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  token: string;
}

export class ResetPasswordDto extends ResetTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: "Enter a new password" })
  @MaxLength(200)
  newPassword: string;
}

export class PasswordPolicyDto {
  @ApiProperty({ enum: PASSWORD_LEVELS })
  @IsIn(PASSWORD_LEVELS)
  level: PasswordLevel;
}
