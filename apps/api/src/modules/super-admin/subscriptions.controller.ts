import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Put, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { SuperAdminAuthGuard } from "./guards/super-admin-auth.guard";
import { CreateSubscriptionDto, PlanActiveDto, PlanDto } from "./dto/subscription.dto";
import { SubscriptionsService } from "./subscriptions.service";

type SuperAdminRequest = Request & { user: { id: string } };

@ApiTags("Super Admin Console")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(SuperAdminAuthGuard)
@Controller("super-admin")
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get("plans")
  @ApiOperation({ summary: "Subscription plans" })
  async plans() {
    return { plans: await this.subscriptions.listPlans() };
  }

  @Post("plans")
  @ApiOperation({ summary: "Add a plan" })
  createPlan(@Req() req: SuperAdminRequest, @Body() dto: PlanDto) {
    return this.subscriptions.createPlan(req.user.id, dto);
  }

  @Put("plans/:id")
  @ApiOperation({ summary: "Change a plan (existing subscriptions keep their price and limits)" })
  updatePlan(@Req() req: SuperAdminRequest, @Param("id", ParseUUIDPipe) id: string, @Body() dto: PlanDto) {
    return this.subscriptions.updatePlan(req.user.id, id, dto);
  }

  @Patch("plans/:id/active")
  @ApiOperation({ summary: "Switch a plan on or off for new subscriptions" })
  setPlanActive(@Req() req: SuperAdminRequest, @Param("id", ParseUUIDPipe) id: string, @Body() dto: PlanActiveDto) {
    return this.subscriptions.setPlanActive(req.user.id, id, dto.isActive);
  }

  @Get("subscriptions")
  @ApiOperation({ summary: "Every company subscription, newest first" })
  async list() {
    return { subscriptions: await this.subscriptions.list() };
  }

  @Post("subscriptions")
  @ApiOperation({ summary: "Give a company a plan for a period; its limits apply at once" })
  create(@Req() req: SuperAdminRequest, @Body() dto: CreateSubscriptionDto) {
    return this.subscriptions.create(req.user.id, dto);
  }

  @Post("subscriptions/:id/cancel")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Cancel a subscription" })
  cancel(@Req() req: SuperAdminRequest, @Param("id", ParseUUIDPipe) id: string) {
    return this.subscriptions.cancel(req.user.id, id);
  }
}
