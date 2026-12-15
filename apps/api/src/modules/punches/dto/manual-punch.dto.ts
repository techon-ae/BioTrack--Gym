import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsDateString, IsOptional, IsUUID } from "class-validator";

export class ManualPunchDto {
  @ApiProperty({ description: "The member who came in" })
  @IsUUID()
  memberId: string;

  @ApiPropertyOptional({ description: "When they came in (ISO time); now when left out" })
  @IsOptional()
  @IsDateString()
  punchedAt?: string;
}
