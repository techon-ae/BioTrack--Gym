import { Type } from "class-transformer";
import { IsIn, IsLatitude, IsLongitude, IsNumber, IsOptional, Max, Min } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

/**
 * A punch from the app. The time is the server's; the location is what the phone reported. Sent as
 * JSON, or as a form with the pictures "selfie" and "turned" when the company checks faces (form
 * fields arrive as text, hence the number conversion).
 */
export class WebClockDto {
  @ApiProperty({ enum: ["CHECK_IN", "CHECK_OUT"] })
  @IsIn(["CHECK_IN", "CHECK_OUT"])
  state: "CHECK_IN" | "CHECK_OUT";

  @ApiPropertyOptional({ example: 25.1972 })
  @IsOptional()
  @Type(() => Number)
  @IsLatitude()
  lat?: number;

  @ApiPropertyOptional({ example: 55.2744 })
  @IsOptional()
  @Type(() => Number)
  @IsLongitude()
  lng?: number;

  @ApiPropertyOptional({ example: 25, description: "Accuracy in metres reported by the phone" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100000)
  accuracyM?: number;
}
