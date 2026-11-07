import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { Type } from "class-transformer";
import { ApiPropertyOptional } from "@nestjs/swagger";

export const DEFAULT_MESSAGES_PAGE_SIZE = 20;
export const MAX_MESSAGES_PAGE_SIZE = 100;

export class ListMessagesQueryDto {
  @ApiPropertyOptional({ description: "1-based page number (default 1)" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ description: `Rows per page (default ${DEFAULT_MESSAGES_PAGE_SIZE}, max ${MAX_MESSAGES_PAGE_SIZE})` })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_MESSAGES_PAGE_SIZE)
  pageSize?: number;

  @ApiPropertyOptional({ description: "Matches message text" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
