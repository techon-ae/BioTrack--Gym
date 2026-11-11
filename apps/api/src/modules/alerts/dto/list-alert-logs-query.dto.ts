import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, Max, Min } from "class-validator";

export class ListAlertLogsQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;

  @ApiPropertyOptional({ enum: ["PENDING", "SENT", "FAILED"] })
  @IsOptional()
  @IsIn(["PENDING", "SENT", "FAILED"])
  status?: "PENDING" | "SENT" | "FAILED";

  @ApiPropertyOptional({ enum: ["LATE", "EARLY_LEAVE", "ABSENCE"] })
  @IsOptional()
  @IsIn(["LATE", "EARLY_LEAVE", "ABSENCE"])
  alertType?: "LATE" | "EARLY_LEAVE" | "ABSENCE";
}
