import type { ResolvedScope, RolePermissionsConfig } from "@biometric/shared";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class UserResponseDto {
  @ApiProperty({ example: "c2c069eb-4a25-4b06-a4db-1a3b5a88c221" })
  id: string;

  @ApiProperty({ example: "admin" })
  username: string;

  @ApiPropertyOptional({ example: "user@mphasis.com" })
  email?: string | null;

  @ApiPropertyOptional({ example: "Jane Doe" })
  name?: string | null;

  @ApiPropertyOptional({ example: "c2c069eb-4a25-4b06-a4db-1a3b5a88c221" })
  organizationId?: string;

  @ApiProperty({ example: "COMPANY_ADMIN" })
  role: string;

  @ApiPropertyOptional({ example: "c2c069eb-4a25-4b06-a4db-1a3b5a88c221" })
  branchId?: string | null;

  @ApiPropertyOptional({ example: "c2c069eb-4a25-4b06-a4db-1a3b5a88c221" })
  employeeId?: string | null;

  @ApiPropertyOptional({ description: "The company has the phone app" })
  mobileApp?: boolean;

  @ApiPropertyOptional({ description: "Company-made role, when set (role is then its base)" })
  customRoleId?: string | null;

  @ApiPropertyOptional({ example: "Shift Supervisor" })
  customRoleName?: string | null;

  @ApiPropertyOptional({ enum: ["12h", "24h"], description: "How this person wants times shown" })
  timeFormat?: string;

  @ApiPropertyOptional({ description: "Whose data this person sees (worked out per session)" })
  scope?: ResolvedScope;

  @ApiPropertyOptional({ description: "Effective role permissions matrix for this user" })
  permissions?: RolePermissionsConfig;

  @ApiProperty({ example: "2026-10-31T10:00:00.000Z" })
  createdAt: Date | string;

  @ApiProperty({ example: "2026-10-31T10:00:00.000Z" })
  updatedAt: Date | string;
}

export class AuthResponseDto {
  @ApiProperty({ example: "Login successful" })
  message: string;

  @ApiProperty({ type: () => UserResponseDto, required: false })
  user?: UserResponseDto;

  /** Set instead of `user` when the email and password fit more than one company: sign in again with one. */
  @ApiProperty({ required: false })
  companies?: { companyId: string; name: string }[];

  /** Set instead of `user` when the account has two-step sign-in: send this ticket with the code. */
  @ApiProperty({ required: false })
  twoStep?: { ticket: string };

  /** The phone app only (header `X-Client: mobile`): it has no cookie jar to rely on, so it sends this as a Bearer token. */
  @ApiProperty({ required: false })
  accessToken?: string;
}
