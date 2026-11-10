import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsInt, IsOptional, Max, Min } from "class-validator";

const FREQUENCIES = ["DAILY", "WEEKLY", "MONTHLY", "NONE"] as const;
const MAX_LIMIT = 1000;

/** Body of PATCH /alerts/settings. Omitted fields keep their value; null clears a limit. */
export class UpdateAlertSettingsDto {
  @ApiPropertyOptional({ nullable: true, example: 3, description: "Alert when late days exceed this" })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_LIMIT)
  lateLimit?: number | null;

  @ApiPropertyOptional({ nullable: true, example: 3, description: "Alert when early-leave days exceed this" })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_LIMIT)
  earlyLeaveLimit?: number | null;

  @ApiPropertyOptional({ nullable: true, example: 2, description: "Alert when absent days exceed this" })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_LIMIT)
  absenceLimit?: number | null;

  @ApiPropertyOptional({ enum: FREQUENCIES })
  @IsOptional()
  @IsIn(FREQUENCIES)
  frequency?: (typeof FREQUENCIES)[number];

  @ApiPropertyOptional({ nullable: true, description: "0 = Sunday to 6 = Saturday (weekly)" })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  weekday?: number | null;

  @ApiPropertyOptional({ nullable: true, description: "1 to 31 (monthly)" })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  monthDay?: number | null;
}
