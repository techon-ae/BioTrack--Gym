import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsOptional, IsEnum } from "class-validator";
import { Role } from "@biometric/shared";

export class UpdateRolePermissionsDto {
  @ApiPropertyOptional({
    enum: Role,
    description: "Role identifier (optional in body since it is in route param)",
    example: Role.BRANCH_ADMIN,
  })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional({
    description: "Manage organization structure (Branches & Departments)",
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  canManageStructure?: boolean;

  @ApiPropertyOptional({
    description: "Manage workforce directory (Employee onboarding, transfers, terminations)",
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  canManageWorkforce?: boolean;

  @ApiPropertyOptional({
    description: "Manage biometric hardware terminals & direct sync (Port 4370)",
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  canManageDevices?: boolean;

  @ApiPropertyOptional({
    description: "Manage shifts, timetables, and monthly roster assignments",
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  canManageShifts?: boolean;

  @ApiPropertyOptional({
    description: "Approve workflow requests (Leaves, Overtime, Missing punch adjustments)",
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  canApproveRequests?: boolean;

  @ApiPropertyOptional({
    description: "Export full attendance logs and reports to CSV / Excel",
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  canExportReports?: boolean;

  @ApiPropertyOptional({
    description: "Read the raw punches collected from biometric devices",
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  canViewPunches?: boolean;
}

