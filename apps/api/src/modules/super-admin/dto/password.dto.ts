import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class SuperAdminChangePasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: "Enter your current password" })
  @MaxLength(200)
  currentPassword!: string;

  @ApiProperty({ minLength: 6 })
  @IsString()
  @MinLength(6)
  @MaxLength(200)
  newPassword!: string;
}

export class CompanyAdminPasswordDto {
  @ApiProperty({ minLength: 6 })
  @IsString()
  @MinLength(6)
  @MaxLength(200)
  newPassword!: string;

  @ApiProperty({ required: false, description: "Also turn off two-step sign-in (lost phone)" })
  @IsOptional()
  @IsBoolean()
  turnOffTwoStep?: boolean;
}
