import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";

export class TwoStepPasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: "Enter your password" })
  @MaxLength(200)
  password!: string;
}

export class TwoStepCodeDto {
  @ApiProperty({ example: "123456" })
  @IsString()
  @IsNotEmpty({ message: "Enter the code" })
  @MaxLength(20)
  code!: string;
}

export class TwoStepLoginDto extends TwoStepCodeDto {
  @ApiProperty({ description: "From the first sign-in step; valid for 5 minutes" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  ticket!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean;
}
