import {
  IsString,
  IsOptional,
  MaxLength,
  IsArray,
  IsUUID,
} from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateGroupDto {
  @ApiPropertyOptional({ example: "Operations Alpha", description: "Employee group display name" })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  name?: string;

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

