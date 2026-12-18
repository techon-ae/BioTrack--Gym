import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { ANTI_PASSBACK_SIDES, MAX_DOOR_NO } from "@biometric/shared";
import { Trimmed } from "../../../common/decorators/field.decorator";

export class AreaDto {
  @ApiProperty() @IsUUID() branchId!: string;
  @ApiProperty() @Trimmed() @IsString() @MaxLength(100) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) description?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class DoorDto {
  @ApiProperty() @IsUUID() branchId!: string;
  @ApiProperty() @Trimmed() @IsString() @MaxLength(100) name!: string;
  @ApiPropertyOptional({ description: "The terminal that opens this door" }) @IsOptional() @IsUUID() deviceId?: string | null;
  @ApiPropertyOptional({ description: "Door number on the terminal (1 to 8)" }) @IsOptional() @IsInt() @Min(1) @Max(MAX_DOOR_NO) doorNo?: number;
  @ApiPropertyOptional() @IsOptional() @IsUUID() areaId?: string | null;
  @ApiPropertyOptional({ enum: ANTI_PASSBACK_SIDES }) @IsOptional() @IsIn(ANTI_PASSBACK_SIDES) antiPassback?: (typeof ANTI_PASSBACK_SIDES)[number];
  @ApiPropertyOptional({ description: "Hours of this door; empty = the plan's hours only" }) @IsOptional() @IsUUID() accessTimezoneId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class OpenDoorDto {
  @ApiPropertyOptional({ description: "Seconds the door stays open (1 to 255, default 5)" }) @IsOptional() @IsInt() @Min(1) @Max(255) seconds?: number;
}

export class AccessWindowDto {
  @ApiProperty({ description: "0 = Sunday" }) @IsInt() @Min(0) @Max(6) day!: number;
  @ApiProperty({ example: "06:00" }) @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: "Use times like 06:00." }) from!: string;
  @ApiProperty({ example: "23:00" }) @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: "Use times like 06:00." }) to!: string;
}

export class AccessTimezoneDto {
  @ApiProperty() @Trimmed() @IsString() @MaxLength(100) name!: string;
  @ApiProperty({ type: [AccessWindowDto] })
  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => AccessWindowDto)
  windows!: AccessWindowDto[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ExportTimezonesDto {
  @ApiPropertyOptional({ description: "One time zone; empty = every active one" }) @IsOptional() @IsUUID() timezoneId?: string;
  @ApiPropertyOptional({ description: "Devices to send to; empty = every device the server connects to" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID("all", { each: true })
  deviceIds?: string[];
}

export class AccessSettingsDto {
  @ApiPropertyOptional({ description: "On: a terminal lets in only members with an active, paid-up plan" }) @IsOptional() @IsBoolean() followsPlan?: boolean;

  @ApiPropertyOptional({ description: "Days after a membership ends that the member can still enter (0 to 30)" })
  @IsOptional() @IsInt() @Min(0) @Max(30) graceDays?: number;
}

export class DoorListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() areaId?: string;
}

export class AreaListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
}
