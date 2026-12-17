import { IsDay } from "../../../common/decorators/field.decorator";
import { IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import { BLOOD_GROUPS, FITNESS_GOALS, MEMBER_SOURCES } from "@biometric/shared";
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

  @ApiPropertyOptional({ example: "Indian" }) @IsOptional() @IsString() @MaxLength(60) nationality?: string;
  @ApiPropertyOptional({ description: "National or Emirates ID number" }) @IsOptional() @IsString() @MaxLength(50) nationalId?: string;
  @ApiPropertyOptional({ example: "2028-03-31", description: "When the ID runs out" })
  @IsOptional()
  @IsDay({ message: "idExpiryDate must be in format YYYY-MM-DD" })
  idExpiryDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) address?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) city?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) emergencyContactName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) emergencyContactPhone?: string;
  @ApiPropertyOptional({ enum: BLOOD_GROUPS }) @IsOptional() @IsIn([...BLOOD_GROUPS, ""]) bloodGroup?: string;
  @ApiPropertyOptional({ example: "172.5", description: "Height in cm (50 to 260)" })
  @IsOptional()
  @Matches(/^(\d{2,3}(\.\d)?)?$/, { message: "Height is in cm, such as 172 or 172.5" })
  heightCm?: string;
  @ApiPropertyOptional({ example: "68.4", description: "Weight in kg (10 to 400)" })
  @IsOptional()
  @Matches(/^(\d{2,3}(\.\d)?)?$/, { message: "Weight is in kg, such as 68 or 68.4" })
  weightKg?: string;
  @ApiPropertyOptional({ description: "Injuries, conditions, allergies" }) @IsOptional() @IsString() @MaxLength(2000) medicalNotes?: string;
  @ApiPropertyOptional({ enum: FITNESS_GOALS }) @IsOptional() @IsIn([...FITNESS_GOALS, ""]) fitnessGoal?: string;
  @ApiPropertyOptional({ enum: MEMBER_SOURCES, description: "How they first heard of the gym" }) @IsOptional() @IsIn([...MEMBER_SOURCES, ""]) source?: string;
  @ApiPropertyOptional({ description: "Free notes about the member" }) @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}
