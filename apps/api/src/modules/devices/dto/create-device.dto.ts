import {
  IsIn,
  IsIP,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export const DEVICE_TYPES = ["REGISTRATION", "ATTENDANCE", "BOTH"] as const;
export type DeviceType = (typeof DEVICE_TYPES)[number];

export class CreateDeviceDto {
  @ApiProperty({ example: "Main Entrance Terminal", description: "Device display name" })
  @IsString()
  @IsNotEmpty({ message: "Device name is required" })
  @MinLength(2)
  @MaxLength(150)
  name: string;

  @ApiProperty({ example: "ZK-A1B2C3D4E5", description: "Hardware serial number (globally unique)" })
  @IsString()
  @IsNotEmpty({ message: "Serial number is required" })
  @MaxLength(100)
  serialNumber: string;

  @ApiProperty({ example: "192.168.1.201", description: "Device IP address (IPv4 or IPv6)" })
  @IsIP(undefined, { message: "Device IP must be a valid IPv4 or IPv6 address" })
  @IsNotEmpty({ message: "Device IP is required" })
  ipAddress: string;

  @ApiProperty({ example: "550e8400-e29b-41d4-a716-446655440000", description: "Branch UUID" })
  @IsUUID("4", { message: "Invalid branch UUID" })
  @IsNotEmpty({ message: "Branch selection is required" })
  branchId: string;

  @ApiProperty({ enum: DEVICE_TYPES, example: "BOTH" })
  @IsIn(DEVICE_TYPES, { message: "Device type must be REGISTRATION, ATTENDANCE or BOTH" })
  deviceType: DeviceType;
}
