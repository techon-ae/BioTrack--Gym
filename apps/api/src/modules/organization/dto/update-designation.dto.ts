import { ArrayUnique, IsArray, IsOptional, IsString, IsUUID, MaxLength, MinLength, IsNotEmpty } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { Omittable } from "../../../common/decorators/field.decorator";
import { Trimmed } from "../../../common/decorators/field.decorator";

export class UpdateDesignationDto {
  @ApiPropertyOptional({ example: "Senior Software Engineer" })
  @Trimmed()
  @IsNotEmpty({ message: "Name cannot be empty" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({ type: [String], description: "All departments that can use it (replaces the list)" })
  @Omittable()
  @IsArray()
  @ArrayUnique()
  @IsUUID("4", { each: true })
  departmentIds?: string[];

  @ApiPropertyOptional({ type: [String], description: "All branches that can use it (replaces the list)" })
  @Omittable()
  @IsArray()
  @ArrayUnique()
  @IsUUID("4", { each: true })
  branchIds?: string[];
}
