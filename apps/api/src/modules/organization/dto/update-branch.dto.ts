import { IsString, MaxLength, MinLength, IsNotEmpty } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { Trimmed } from "../../../common/decorators/field.decorator";

export class UpdateBranchDto {
  @ApiProperty({ example: "Abu Dhabi Hub" })
  @Trimmed()
  @IsNotEmpty({ message: "Name cannot be empty" })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name: string;
}
