import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateNested } from "class-validator";
import { ASSISTANT_HISTORY_MAX, ASSISTANT_QUESTION_MAX, ASSISTANT_TURN_MAX } from "@biometric/shared";
import { Trimmed } from "../../../common/decorators/field.decorator";

export class AssistantTurnDto {
  @ApiProperty({ enum: ["user", "assistant"] })
  @IsIn(["user", "assistant"])
  role!: "user" | "assistant";

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(ASSISTANT_TURN_MAX)
  text!: string;
}

export class AssistantFeedbackDto {
  @ApiProperty()
  @IsBoolean()
  helpful!: boolean;
}

export class AskAssistantDto {
  @ApiProperty({ example: "Who was late yesterday?" })
  @Trimmed()
  @IsString()
  @IsNotEmpty({ message: "Type a question" })
  @MaxLength(ASSISTANT_QUESTION_MAX)
  question!: string;

  @ApiPropertyOptional({ type: [AssistantTurnDto], description: "Earlier messages of this chat" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ASSISTANT_HISTORY_MAX)
  @ValidateNested({ each: true })
  @Type(() => AssistantTurnDto)
  history?: AssistantTurnDto[];
}
