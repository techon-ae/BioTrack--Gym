import {
  IsBoolean,
  IsIn,
  IsInt,
  IsIP,
  IsOptional,
  Max,
  Min,
  IsNotEmpty,
  IsString,
  IsUUID,
  ValidateIf,
  MaxLength,
  MinLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Trimmed } from "../../../common/decorators/field.decorator";

export const DEVICE_TYPES = ["REGISTRATION", "ATTENDANCE", "BOTH"] as const;
export type DeviceType = (typeof DEVICE_TYPES)[number];

export const DEVICE_BRANDS = ["ZKTECO", "TIMMY"] as const;
export type DeviceBrand = (typeof DEVICE_BRANDS)[number];

export const CONNECTION_MODES = ["PUSH", "PULL"] as const;
export type ConnectionMode = (typeof CONNECTION_MODES)[number];

export class CreateDeviceDto {
  @ApiProperty({ example: "Main Entrance Terminal", description: "Device display name" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "Device name is required" })
  @MinLength(2)
  @MaxLength(150)
  name: string;

  @ApiProperty({ example: "ZK-A1B2C3D4E5", description: "Hardware serial number (globally unique)" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "Serial number is required" })
  @MaxLength(100)
  serialNumber: string;

  @ApiPropertyOptional({ example: "192.168.1.201", description: "Device IP address (IPv4 or IPv6). Only needed when the server reads the device (PULL); a device that connects to the cloud has none." })
  @ValidateIf((_, v) => typeof v === "string" && v.trim() !== "")
  @IsIP(undefined, { message: "Device IP must be a valid IPv4 or IPv6 address" })
  ipAddress?: string;

  @ApiProperty({ example: "550e8400-e29b-41d4-a716-446655440000", description: "Branch UUID" })
  @IsUUID("4", { message: "Invalid branch UUID" })
  @IsNotEmpty({ message: "Branch selection is required" })
  branchId: string;

  @ApiProperty({ enum: DEVICE_TYPES, example: "BOTH" })
  @IsIn(DEVICE_TYPES, { message: "Device type must be REGISTRATION, ATTENDANCE or BOTH" })
  deviceType: DeviceType;

  @ApiPropertyOptional({
    enum: CONNECTION_MODES,
    example: "PUSH",
    description: "PUSH: the device sends punches to us. PULL: our worker connects to the device IP and port.",
  })
  @IsOptional()
  @IsIn(CONNECTION_MODES, { message: "Connection mode must be PUSH or PULL" })
  connectionMode?: ConnectionMode;

  @ApiPropertyOptional({ enum: DEVICE_BRANDS, example: "ZKTECO", description: "Which machine family a PULL device is (decides how the worker talks to it)" })
  @IsOptional()
  @IsIn(DEVICE_BRANDS, { message: "Brand must be ZKTECO or TIMMY" })
  brand?: DeviceBrand;

  @ApiPropertyOptional({ description: "Web admin password of the device (Timmy). Stored, never returned. On edit, leave empty to keep the saved one." })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  devicePassword?: string;

  @ApiPropertyOptional({ description: "Zone of the gym this device is in (an area of its branch); empty on edit clears it" })
  @IsOptional()
  @ValidateIf((_, v) => typeof v === "string" && v !== "")
  @IsUUID("4", { message: "Invalid area UUID" })
  areaId?: string;

  @ApiPropertyOptional({
    default: true,
    description: "People enrolled on this terminal who have no member yet become members (department Unassigned)",
  })
  @IsOptional()
  @IsBoolean()
  importUsers?: boolean;

  @ApiPropertyOptional({ example: 4370, description: "Device TCP port (used in PULL mode)" })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  port?: number;
}
