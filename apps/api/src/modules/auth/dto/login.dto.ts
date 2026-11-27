import { IsNotEmpty, IsOptional, IsString, MinLength, IsBoolean, IsUUID } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class LoginDto {
  @ApiProperty({
    example: "admin",
    description: "Username or work email address",
  })
  @IsString()
  @IsNotEmpty({ message: "Username or email is required" })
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
