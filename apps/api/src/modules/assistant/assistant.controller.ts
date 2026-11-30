import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Logger,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Response } from "express";
import { errorText } from "@biometric/db";
import type { AssistantEvent } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { AssistantService } from "./assistant.service";
import { AskAssistantDto, AssistantFeedbackDto } from "./dto/assistant.dto";

@ApiTags("AI Assistant")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("assistant")
export class AssistantController {
  private readonly log = new Logger(AssistantController.name);

  constructor(private readonly assistant: AssistantService) {}

  private orgId(user: UserResponseDto): string {
    if (!user.organizationId) throw new UnauthorizedException("User does not belong to an active company context.");
    return user.organizationId;
  }

  @Get("status")
  @ApiOperation({ summary: "Whether the assistant is set up on the server and switched on for the company" })
  status(@CurrentUser() user: UserResponseDto) {
    return this.assistant.status(this.orgId(user));
  }

  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post("ask")
  @ApiOperation({
    summary: "Ask a question; the answer comes back as a stream of events. Nothing is changed, and the words are not stored",
  })
  async ask(@CurrentUser() user: UserResponseDto, @Body() dto: AskAssistantDto, @Res() res: Response) {
    this.orgId(user);
    const gone = new AbortController();
    res.on("close", () => gone.abort());
    // The stream starts with the first event, so a refusal before that is an ordinary error answer.
    const send = (event: AssistantEvent) => {
      if (res.destroyed) return;
      if (!res.headersSent) {
        res.writeHead(HttpStatus.OK, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          // Tells nginx to pass each event on at once.
          "X-Accel-Buffering": "no",
        });
      }
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };
    try {
      const result = await this.assistant.ask(user, dto.question, dto.history ?? [], { send, signal: gone.signal });
      send({ type: "done", result });
    } catch (err) {
      if (!res.headersSent) throw err;
      if (!(err instanceof HttpException)) this.log.error(`Assistant answer failed: ${errorText(err)}`);
      send({ type: "error", message: err instanceof HttpException ? err.message : "The assistant could not answer." });
    }
    res.end();
  }

  @Post("answers/:id/feedback")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Say whether one of my answers was helpful" })
  rate(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: AssistantFeedbackDto) {
    this.orgId(user);
    return this.assistant.rate(user, id, dto.helpful);
  }
}
