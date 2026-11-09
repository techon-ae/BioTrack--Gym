import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export const MESSAGE_KINDS = ["PRIVATE", "PUBLIC"] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

/** Terminals only fit short notices. */
export const MESSAGE_MAX_LENGTH = 200;
/** Longest allowed display window: 30 days. */
export const MESSAGE_MAX_DURATION_MINUTES = 30 * 24 * 60;
const MAX_TARGETS = 100;

export class CreateMessageDto {
  @ApiProperty({
    enum: MESSAGE_KINDS,
    description: "PRIVATE shows to one employee after they punch; PUBLIC shows to everyone on the device.",
  })
  @IsIn(MESSAGE_KINDS, { message: "Message kind must be PRIVATE or PUBLIC" })
  kind: MessageKind;

  @ApiProperty({ example: "Fire drill today at 4 PM. Assemble at the parking lot." })
  @IsString()
  @IsNotEmpty({ message: "Message content is required" })
  @MaxLength(MESSAGE_MAX_LENGTH, {
    message: `Message must be at most ${MESSAGE_MAX_LENGTH} characters`,
  })
  content: string;

  @ApiPropertyOptional({ description: "ISO start time. Defaults to now." })
  @IsOptional()
  @IsDateString({}, { message: "Start time must be a valid ISO date" })
  startsAt?: string;

  @ApiProperty({ example: 60, description: "How long the message stays on the device, in minutes" })
  @IsInt({ message: "Duration must be a whole number of minutes" })
  @Min(1, { message: "Duration must be at least 1 minute" })
  @Max(MESSAGE_MAX_DURATION_MINUTES, { message: "Duration cannot exceed 30 days" })
  durationMinutes: number;

  @ApiPropertyOptional({ description: "PRIVATE only: the employee the message is for" })
  @IsOptional()
  @IsUUID("4", { message: "Invalid employee UUID" })
  employeeId?: string;

  @ApiPropertyOptional({ type: [String], description: "PUBLIC only: target branches" })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_TARGETS)
  @IsUUID("4", { each: true, message: "Invalid branch UUID" })
  branchIds?: string[];

  @ApiPropertyOptional({ type: [String], description: "PUBLIC only: target departments" })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_TARGETS)
  @IsUUID("4", { each: true, message: "Invalid department UUID" })
  departmentIds?: string[];

  @ApiPropertyOptional({ type: [String], description: "PUBLIC only: target designations" })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_TARGETS)
  @IsUUID("4", { each: true, message: "Invalid designation UUID" })
  designationIds?: string[];
}
