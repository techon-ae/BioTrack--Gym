import { ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from "class-validator";

const MISSING_CHECKOUT_RESULTS = ["INCOMPLETE", "ABSENT"] as const;
const OVERTIME_MODES = ["DISABLED", "APPROVAL", "AUTO"] as const;
const MINUTES_IN_DAY = 1440;

/**
 * Body of PATCH /users/policy-rules. The web form sends back the whole rule set it
 * received (including read-only fields such as `id`, `scope`, `gracePeriodMinutes`
 * and `isActive`), so those are accepted here but ignored by the service.
 * Every field is optional: omitted fields keep their current value.
 */
export class UpdatePolicyRulesDto {
  @ApiPropertyOptional({ description: "Read-only; ignored on update" })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiPropertyOptional({ example: "Global Company Attendance Policy" })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({ description: "Read-only; ignored on update" })
  @IsOptional()
  @IsString()
  scope?: string;

  @ApiPropertyOptional({ description: "Read-only; ignored on update" })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MINUTES_IN_DAY)
  gracePeriodMinutes?: number;

  @ApiPropertyOptional({ example: 120, description: "Minutes late that counts as a half day" })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MINUTES_IN_DAY)
  halfDayLateMinutes?: number;

  @ApiPropertyOptional({ example: 240, description: "Minutes late that counts as a full-day absence" })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MINUTES_IN_DAY)
  fullDayLateMinutes?: number;

  @ApiPropertyOptional({ example: 60, description: "Minutes of early leave that counts as a half day" })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MINUTES_IN_DAY)
  earlyLeaveMinutes?: number;

  @ApiPropertyOptional({ enum: MISSING_CHECKOUT_RESULTS })
  @IsOptional()
  @IsIn(MISSING_CHECKOUT_RESULTS)
  missingCheckoutResult?: (typeof MISSING_CHECKOUT_RESULTS)[number];

  @ApiPropertyOptional({ enum: OVERTIME_MODES })
  @IsOptional()
  @IsIn(OVERTIME_MODES)
  overtimeMode?: (typeof OVERTIME_MODES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  weekendOtEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  holidayOtEnabled?: boolean;

  @ApiPropertyOptional({ description: "Read-only; ignored on update" })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
