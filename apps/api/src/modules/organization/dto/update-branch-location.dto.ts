import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayUnique, IsArray, IsIP, IsInt, IsLatitude, IsLongitude, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min, ValidateIf, ValidateNested } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { GEOFENCE_MAX_M, GEOFENCE_MIN_M, MAX_PUNCH_PLACES } from "@biometric/shared";
import { Trimmed } from "../../../common/decorators/field.decorator";

export class PunchPlaceDto {
  @ApiProperty({ example: "North site" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "Give each place a name" })
  @MaxLength(60)
  name: string;

  @ApiProperty({ example: 25.25 })
  @IsLatitude()
  lat: number;

  @ApiProperty({ example: 55.33 })
  @IsLongitude()
  lng: number;

  @ApiProperty({ example: 150 })
  @IsInt()
  @Min(GEOFENCE_MIN_M)
  @Max(GEOFENCE_MAX_M)
  radiusM: number;
}

/** The punching area for web clock-in. Latitude and longitude are set together, or both cleared. */
export class UpdateBranchLocationDto {
  @ApiPropertyOptional({ example: 25.1972, nullable: true })
  @ValidateIf((o) => o.latitude !== null)
  @IsLatitude({ message: "Latitude must be between -90 and 90" })
  latitude: number | null;

  @ApiPropertyOptional({ example: 55.2744, nullable: true })
  @ValidateIf((o) => o.longitude !== null)
  @IsLongitude({ message: "Longitude must be between -180 and 180" })
  longitude: number | null;

  @ApiProperty({ example: 200, description: `Metres around the point, ${GEOFENCE_MIN_M} to ${GEOFENCE_MAX_M}` })
  @IsInt()
  @Min(GEOFENCE_MIN_M)
  @Max(GEOFENCE_MAX_M)
  radiusM: number;

  @ApiPropertyOptional({ type: [String], description: "Office network IPs. Empty: no network check." })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @IsIP(undefined, { each: true, message: "Enter valid IP addresses" })
  allowedIps?: string[];

  @ApiPropertyOptional({ type: [PunchPlaceDto], description: "Other places this branch's people may punch at. Left out: unchanged." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PUNCH_PLACES)
  @ValidateNested({ each: true })
  @Type(() => PunchPlaceDto)
  places?: PunchPlaceDto[];
}
