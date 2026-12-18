import { IsDay } from "../../../common/decorators/field.decorator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from "class-validator";
import { DEVICE_COMMAND_KINDS } from "@biometric/shared";
import { Trimmed } from "../../../common/decorators/field.decorator";


/** What the screen can ask a terminal to do. Which fields are needed depends on `kind` (checked in the service). */
export class RunDeviceCommandDto {
  @ApiProperty({ enum: DEVICE_COMMAND_KINDS }) @IsIn(DEVICE_COMMAND_KINDS) kind!: (typeof DEVICE_COMMAND_KINDS)[number];

  @ApiPropertyOptional({ description: "OPEN_DOOR: seconds the door stays open (1 to 255, default 5)" })
  @IsOptional() @IsInt() @Min(1) @Max(255) seconds?: number;

  @ApiPropertyOptional({ description: "OPEN_DOOR on a Timmy terminal: door number 1 to 8 (default 1)" })
  @IsOptional() @IsInt() @Min(1) @Max(8) doorNo?: number;

  @ApiPropertyOptional({ description: "ENROLL: the member to enrol" })
  @IsOptional() @IsUUID() memberId?: string;

  @ApiPropertyOptional({ description: "ENROLL: finger 0 to 9" })
  @IsOptional() @IsInt() @Min(0) @Max(9) finger?: number;

  @ApiPropertyOptional({ description: "CUSTOM on a TCP terminal: the command number" })
  @IsOptional() @IsInt() @Min(1) @Max(65535) opcode?: number;

  @ApiPropertyOptional({ description: "CUSTOM on a TCP terminal: data as hex bytes" })
  @IsOptional() @Matches(/^([0-9a-fA-F]{2})*$/, { message: "The data must be hex bytes such as 0A1B." }) @MaxLength(2048) dataHex?: string;

  @ApiPropertyOptional({ description: "CUSTOM on a push terminal: the exact command line" })
  @IsOptional() @IsString() @Matches(/^[^\r\n\0]*$/, { message: "The command must be one line." }) @MaxLength(500) line?: string;

  @ApiPropertyOptional({ description: "CLEAR_*: must be true; erasing cannot be undone" })
  @IsOptional() @IsBoolean() confirm?: boolean;

  @ApiPropertyOptional({ description: "EDIT_LICENSE" })
  @Trimmed() @IsOptional() @IsString() @MaxLength(120) licenseNumber?: string;

  @ApiPropertyOptional({ description: "EDIT_LICENSE: expiry date, empty = none" })
  @IsOptional() @IsDay({ message: "Use a date like 2026-12-31." }) licenseExpiresOn?: string;
}
