import { IsNotEmpty, IsOptional, IsString, MinLength, IsBoolean, IsUUID, IsEmail } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class LoginDto {
  @ApiProperty({
    example: "admin@mphasis.com",
    description: "The email address",
  })
  @IsEmail({}, { message: "Enter a valid email address" })
  identifier: string;

  @ApiProperty({
    example: "Admin@123",
    description: "Account password (min 6 characters)",
  })
  @IsString()
  @MinLength(6, { message: "Password must be at least 6 characters" })
  @IsNotEmpty({ message: "Password is required" })
  password: string;

  @ApiPropertyOptional({ description: "The company picked from the list a first sign-in returned" })
  @IsOptional()
  @IsUUID("all")
  companyId?: string;

  @ApiPropertyOptional({
    example: true,
    description: "Remember session for 30 days",
  })
  @IsBoolean()
  @IsOptional()
  rememberMe?: boolean = false;
}
