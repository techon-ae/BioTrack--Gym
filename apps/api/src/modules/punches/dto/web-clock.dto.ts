import { Type } from "class-transformer";
import { IsIn, IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { APP_PUNCH_STATES, PUNCH_REMARK_MAX, type AppPunchState } from "@biometric/shared";

/**
 * A punch from the app. The time is the server's; the location is what the phone reported. Sent as
 * JSON, or as a form with the picture "selfie" when the company checks faces (form
 * fields arrive as text, hence the number conversion).
 */
export class WebClockDto {
  @ApiProperty({ enum: APP_PUNCH_STATES })
  @IsIn(APP_PUNCH_STATES)
  state: AppPunchState;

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

  @ApiPropertyOptional({ example: "Sheikh Zayed Road, Dubai", description: "The place in words, from the phone" })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string;

  @ApiPropertyOptional({ example: "Visiting a client", description: "The person's own note with the punch" })
  @IsOptional()
  @IsString()
  @MaxLength(PUNCH_REMARK_MAX)
  remark?: string;
}
