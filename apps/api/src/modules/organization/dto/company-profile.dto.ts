import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsEmail, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, ValidateIf } from "class-validator";
import { COMPANY_FIELD_LIMITS } from "@biometric/shared";
import { Trimmed } from "../../../common/decorators/field.decorator";

export class CompanyProfileDto {
  @ApiProperty({ example: "Al Jasir Technologies" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "Enter the company name" })
  @MaxLength(COMPANY_FIELD_LIMITS.name)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(COMPANY_FIELD_LIMITS.address)
  address?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(COMPANY_FIELD_LIMITS.city)
  city?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(COMPANY_FIELD_LIMITS.country)
  country?: string | null;

  @ApiPropertyOptional({ example: "+971 4 123 4567" })
  @ValidateIf((o: CompanyProfileDto) => Boolean(o.phone))
  @IsString()
  @MaxLength(COMPANY_FIELD_LIMITS.phone)
  @Matches(/^[0-9+()\-\s.]+$/, { message: "Phone can hold digits, spaces and + ( ) - . only" })
  phone?: string | null;

  @ApiPropertyOptional({ example: "info@company.com" })
  @ValidateIf((o: CompanyProfileDto) => Boolean(o.email))
  @IsEmail({}, { message: "Enter a valid email address" })
  @MaxLength(COMPANY_FIELD_LIMITS.email)
  email?: string | null;

  @ApiPropertyOptional({ example: "www.company.com" })
  @ValidateIf((o: CompanyProfileDto) => Boolean(o.website))
  @IsString()
  @MaxLength(COMPANY_FIELD_LIMITS.website)
  @Matches(/^[^\s]+\.[^\s]+$/, { message: "Enter a website like www.company.com" })
  website?: string | null;
}
