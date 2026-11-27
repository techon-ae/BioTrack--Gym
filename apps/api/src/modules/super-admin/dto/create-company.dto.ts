import { IsEmail, IsOptional, IsString } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { CompanySettingsDto } from "./company-settings.dto";

export class CreateCompanyDto extends CompanySettingsDto {
  @ApiProperty({ example: "admin@company.com", description: "Email for initial Company Administrator" })
  @IsEmail({}, { message: "Valid email address required for company administrator" })
  firstAdminEmail: string;

  @ApiPropertyOptional({ example: "Admin@123", description: "Initial password for Company Administrator" })
  @IsString()
  @IsOptional()
  firstAdminPassword?: string = "Admin@123";
}
