import { IsString, MaxLength, MinLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class UpdateBranchDto {
  @ApiProperty({ example: "Abu Dhabi Hub" })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name: string;
}
