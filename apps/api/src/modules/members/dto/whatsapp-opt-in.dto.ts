import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean } from "class-validator";

export class WhatsAppOptInDto {
  @ApiProperty({ description: "false stops every automatic WhatsApp message to this member" })
  @IsBoolean()
  optIn!: boolean;
}
