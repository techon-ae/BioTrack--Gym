import {
  IsNotEmpty,
  IsString,
  IsOptional,
  MaxLength,
  IsArray,
  IsUUID,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Trimmed } from "../../../common/decorators/field.decorator";

export class CreateGroupDto {
  @ApiProperty({ example: "Operations Alpha", description: "Employee group display name" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "Group name is required" })
  @MaxLength(150)
  name: string;

  @ApiPropertyOptional({ example: "Cross-functional operations task force", description: "Group description" })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    example: ["c81d4e2e-bcf2-11e6-869b-7df92533d2db"],
    description: "Array of Employee UUIDs belonging to this group",
  })
  @IsOptional()
  @IsArray()
  @IsUUID("all", { each: true, message: "Each memberId must be a valid UUID" })
  memberIds?: string[];
}

