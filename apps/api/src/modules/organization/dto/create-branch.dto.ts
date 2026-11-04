import { IsNotEmpty, IsString, MinLength, MaxLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class CreateBranchDto {
  @ApiProperty({ example: "Downtown Technical Center", description: "Branch physical location name" })
  @IsString()
  @IsNotEmpty({ message: "Branch name is required" })
  @MinLength(2)
  @MaxLength(150)
  name: string;

  @ApiProperty({ example: "branchadmin_downtown", description: "Username for the new Branch Admin login" })
  @IsString()
  @IsNotEmpty({ message: "Branch Admin username is required" })
  @MinLength(3)
  @MaxLength(100)
  username: string;

  @ApiProperty({ example: "Branch@12345", description: "Initial password for Branch Admin" })
  @IsString()
  @IsNotEmpty({ message: "Branch Admin password is required" })
  @MinLength(6, { message: "Password must be at least 6 characters" })
  password: string;
}

