import {
  IsArray,
  IsNotEmpty,
  IsString,
  IsUUID,
  ArrayMinSize,
  MaxLength,
  MinLength,
} from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { Trimmed } from "../../../common/decorators/field.decorator";

export class CreateDesignationDto {
  @ApiProperty({ example: "Senior Biometric Systems Engineer", description: "Designation title" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "Designation name is required" })
  @MinLength(2)
  @MaxLength(150)
  name: string;

  @ApiProperty({
    example: ["550e8400-e29b-41d4-a716-446655440001"],
    description: "Departments in which this designation can be assigned",
  })
  @IsArray()
  @ArrayMinSize(1, { message: "A designation must be linked to at least one department" })
  @IsUUID("4", { each: true, message: "Each department ID must be a valid UUID" })
  departmentIds: string[];

  @ApiProperty({
    example: ["550e8400-e29b-41d4-a716-446655440002"],
    description: "Branches in which this designation can be used",
  })
  @IsArray()
  @ArrayMinSize(1, { message: "A designation must be linked to at least one branch" })
  @IsUUID("4", { each: true, message: "Each branch ID must be a valid UUID" })
  branchIds: string[];
}

