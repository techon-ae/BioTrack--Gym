import { Body, Controller, Get, HttpCode, HttpStatus, Post, UnauthorizedException, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { AssistantService } from "./assistant.service";
import { AskAssistantDto } from "./dto/assistant.dto";

@ApiTags("AI Assistant")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("assistant")
export class AssistantController {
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
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Ask a question; answered from the data the person may see, nothing is changed or stored" })
  ask(@CurrentUser() user: UserResponseDto, @Body() dto: AskAssistantDto) {
    this.orgId(user);
    return this.assistant.ask(user, dto.question, dto.history ?? []);
  }
}
