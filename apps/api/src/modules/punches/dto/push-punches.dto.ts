import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export const PUNCH_STATES = ["CHECK_IN", "CHECK_OUT", "BREAK_OUT", "BREAK_IN", "OT_IN", "OT_OUT", "UNKNOWN"] as const;
export const VERIFY_MODES = ["FINGERPRINT", "FACE", "CARD", "PASSWORD", "OTHER"] as const;
export type PunchStateValue = (typeof PUNCH_STATES)[number];
export type VerifyModeValue = (typeof VERIFY_MODES)[number];

export class DevicePunchDto {
  @ApiProperty({ example: "1001", description: "Employee PIN as stored on the device" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  pin: string;

  @ApiProperty({ example: "2026-11-06 09:01:14", description: "Device wall-clock time (branch time zone)" })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d+)?$/, {
    message: "time must be the device local time like YYYY-MM-DD HH:mm:ss (no time zone suffix)",
  })
  time: string;

  @ApiPropertyOptional({ enum: PUNCH_STATES })
  @IsOptional()
  @IsIn(PUNCH_STATES)
  state?: PunchStateValue;

  @ApiPropertyOptional({ enum: VERIFY_MODES })
  @IsOptional()
  @IsIn(VERIFY_MODES)
  verifyMode?: VerifyModeValue;
}

/** The standard shape every driver (generic JSON today, brand protocols later) produces. */
export class PushPunchesDto {
  @ApiProperty({ example: "ZK-A1B2C3D4E5" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  serialNumber: string;

  @ApiProperty({ description: "Device secret issued when the device was registered" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  secret: string;

  @ApiProperty({ type: [DevicePunchDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => DevicePunchDto)
  punches: DevicePunchDto[];
}
