import { IsDay } from "../../../common/decorators/field.decorator";
import { IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { DEVICE_PRIVILEGES, GENDERS } from "@biometric/shared";

/**
 * Optional personal details, shared by the create and update bodies. An empty string clears a
 * text field on update.
 */
export class MemberProfileDto {
  @ApiPropertyOptional({ example: "+971 50 123 4567", description: "Mobile number" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  mobile?: string;

  @ApiPropertyOptional({ enum: GENDERS })
  @IsOptional()
  @IsIn([...GENDERS, ""])
  gender?: string;

  @ApiPropertyOptional({ example: "1990-05-20", description: "Birthday (YYYY-MM-DD)" })
  @IsOptional()
  @IsDay({ message: "birthDate must be in format YYYY-MM-DD" })
  birthDate?: string;

  @ApiPropertyOptional({ example: "N1234567", description: "Passport number" })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  passportNo?: string;

  @ApiPropertyOptional({ example: "REF-1042", description: "The gym own reference number" })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  referenceNo?: string;

  @ApiPropertyOptional({ example: "1234567890", description: "Card number the terminal reads (digits)" })
  @IsOptional()
  @Matches(/^[0-9]{0,10}$/, { message: "Card number must be digits only" })
  cardNo?: string;

  @ApiPropertyOptional({ enum: DEVICE_PRIVILEGES, description: "USER = punch only, ADMIN = may open the terminal menu" })
  @IsOptional()
  @IsIn(DEVICE_PRIVILEGES)
  devicePrivilege?: string;
}
