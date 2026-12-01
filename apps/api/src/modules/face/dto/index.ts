import { IsBoolean } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class FaceSettingsDto {
  @ApiProperty({ description: "App punches need a face check" })
  @IsBoolean()
  enabled: boolean;
}

export class FaceConsentDto {
  @ApiProperty({ description: "true agrees to the face check; false withdraws and deletes saved pictures" })
  @IsBoolean()
  agree: boolean;
}
