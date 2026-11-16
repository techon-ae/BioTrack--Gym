import { ApiProperty } from "@nestjs/swagger";
import { IsIn } from "class-validator";

export const TIME_FORMATS = ["12h", "24h"] as const;
export type TimeFormatValue = (typeof TIME_FORMATS)[number];

export class UpdatePreferencesDto {
  @ApiProperty({ enum: TIME_FORMATS, example: "12h", description: "How this person wants times shown: 12-hour or 24-hour" })
  @IsIn(TIME_FORMATS, { message: "Time format must be 12h or 24h" })
  timeFormat: TimeFormatValue;
}
