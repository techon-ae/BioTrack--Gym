import { ArrayUnique, IsArray, IsOptional, IsString, IsUUID, MaxLength, MinLength } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateDesignationDto {
  @ApiPropertyOptional({ example: "Senior Software Engineer" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({ type: [String], description: "All departments that can use it (replaces the list)" })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID("4", { each: true })
  departmentIds?: string[];

  @ApiPropertyOptional({ type: [String], description: "All branches that can use it (replaces the list)" })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID("4", { each: true })
  branchIds?: string[];
}
