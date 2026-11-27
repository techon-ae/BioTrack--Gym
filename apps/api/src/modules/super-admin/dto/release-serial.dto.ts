import { IsNotEmpty, IsString, MaxLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { Trimmed } from "../../../common/decorators/field.decorator";

export class ReleaseSerialDto {
  @ApiProperty({ example: "CQZ7224960012" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "Enter the serial number" })
  @MaxLength(100)
  serialNumber: string;
}
