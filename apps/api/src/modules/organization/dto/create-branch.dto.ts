import { IsEmail, IsNotEmpty, IsString, MinLength, MaxLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { Trimmed } from "../../../common/decorators/field.decorator";

export class CreateBranchDto {
  @ApiProperty({ example: "Downtown Technical Center", description: "Branch physical location name" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "Branch name is required" })
  @MinLength(2)
  @MaxLength(150)
  name: string;

  @ApiProperty({ example: "downtown.admin@company.com", description: "Email the new Branch Admin signs in with" })
  @IsEmail({}, { message: "Enter a valid email address for the Branch Admin" })
  @MaxLength(200)
  email: string;

  @ApiProperty({ example: "Branch@12345", description: "Initial password for Branch Admin" })
  @IsString()
  @IsNotEmpty({ message: "Branch Admin password is required" })
  @MinLength(6, { message: "Password must be at least 6 characters" })
  password: string;
}

