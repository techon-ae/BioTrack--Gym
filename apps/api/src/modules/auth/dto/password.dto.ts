import { IsEmail, IsNotEmpty, IsString, MaxLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

// The password rule itself is checked in the service (passwordProblem in @biometric/shared).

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

export class SetEmailDto {
  @ApiProperty({ example: "sarah@company.com" })
  @IsEmail({}, { message: "Enter a valid email address" })
  @MaxLength(200)
  email: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: "sarah@company.com", description: "The account's email" })
  @IsEmail({}, { message: "Enter a valid email address" })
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
