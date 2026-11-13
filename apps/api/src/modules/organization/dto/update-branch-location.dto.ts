import { ArrayMaxSize, ArrayUnique, IsArray, IsIP, IsInt, IsLatitude, IsLongitude, IsOptional, Max, Min, ValidateIf } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { GEOFENCE_MAX_M, GEOFENCE_MIN_M } from "@biometric/shared";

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
}
