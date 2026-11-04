import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsInt,
  Min,
  Matches,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateCompanyDto {
  @ApiProperty({ example: "Mphasis Tech Global", description: "Company full display name" })
  @IsString()
  @IsNotEmpty({ message: "Company name is required" })
  name: string;

  @ApiProperty({
    example: "mphasis",
    description: "Corporate ID / unique slug (3-63 chars, lowercase, numbers, hyphens)",
  })
  @IsString()
  @Matches(/^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])?$/, {
    message: "Corporate ID must be 3-63 lowercase alphanumeric characters or hyphens, without leading/trailing hyphens",
  })
  slug: string;

  @ApiPropertyOptional({ example: "Asia/Kolkata", default: "Asia/Kolkata" })
  @IsString()
  @IsOptional()
  defaultTimezone?: string = "Asia/Kolkata";

  @ApiPropertyOptional({ example: "ENTERPRISE" })
  @IsString()
  @IsOptional()
  planCode?: string = "PRO";

  @ApiPropertyOptional({ example: 10, description: "Max allowed physical branches" })
  @IsInt()
  @Min(1)
  @IsOptional()
  maxBranches?: number;

  @ApiPropertyOptional({ example: 500, description: "Max active employees limit" })
  @IsInt()
  @Min(1)
  @IsOptional()
  maxEmployees?: number;

  @ApiPropertyOptional({ example: 20, description: "Max biometric wall devices limit" })
  @IsInt()
  @Min(1)
  @IsOptional()
  maxDevices?: number;

  @ApiPropertyOptional({ example: "2026-12-31T23:59:59.000Z" })
  @IsOptional()
  trialEndsAt?: string;

  @ApiProperty({ example: "admin@mphasis.com", description: "Email for initial Company Administrator" })
  @IsEmail({}, { message: "Valid email address required for company administrator" })
  firstAdminEmail: string;

  @ApiPropertyOptional({ example: "Admin@123", description: "Initial password for Company Administrator" })
  @IsString()
  @IsOptional()
  firstAdminPassword?: string = "Admin@123";
}

