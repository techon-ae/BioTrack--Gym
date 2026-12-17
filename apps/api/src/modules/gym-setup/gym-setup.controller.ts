import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { ActiveDto, DiscountDto, PaymentMethodDto, PlanCategoryDto, PlanDto, TrainerDto } from "./dto/setup.dto";
import { PlansService } from "./plans.service";
import { PaymentsSetupService } from "./payments-setup.service";
import { TrainersService } from "./trainers.service";

/**
 * The lists a gym sets up once: plans and plan groups, payment methods and discounts.
 * Reading is also allowed with the memberships right, since the membership form needs them.
 */
@ApiTags("Gym setup")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller()
export class GymSetupController {
  constructor(
    private readonly plans: PlansService,
    private readonly money: PaymentsSetupService,
    private readonly trainers: TrainersService
  ) {}

  // Plan groups
  @Get("plan-categories")
  @RequirePermission(["subscription_plans", "read"], ["memberships", "read"])
  @ApiOperation({ summary: "Plan groups" })
  listCategories(@CurrentUser() user: UserResponseDto) {
    return this.plans.listCategories(user);
  }

  @Post("plan-categories")
  @RequirePermission(["subscription_plans", "create"])
  createCategory(@CurrentUser() user: UserResponseDto, @Body() dto: PlanCategoryDto) {
    return this.plans.createCategory(user, dto);
  }

  @Put("plan-categories/:id")
  @RequirePermission(["subscription_plans", "update"])
  updateCategory(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: PlanCategoryDto) {
    return this.plans.updateCategory(user, id, dto);
  }

  @Delete("plan-categories/:id")
  @RequirePermission(["subscription_plans", "delete"])
  removeCategory(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    return this.plans.removeCategory(user, id);
  }

  // Plans
  @Get("plans")
  @RequirePermission(["subscription_plans", "read"], ["memberships", "read"])
  @ApiOperation({ summary: "Plans the gym sells" })
  listPlans(@CurrentUser() user: UserResponseDto) {
    return this.plans.listPlans(user);
  }

  @Post("plans")
  @RequirePermission(["subscription_plans", "create"])
  createPlan(@CurrentUser() user: UserResponseDto, @Body() dto: PlanDto) {
    return this.plans.createPlan(user, dto);
  }

  @Put("plans/:id")
  @RequirePermission(["subscription_plans", "update"])
  updatePlan(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: PlanDto) {
    return this.plans.updatePlan(user, id, dto);
  }

  @Patch("plans/:id/active")
  @RequirePermission(["subscription_plans", "update"])
  setPlanActive(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ActiveDto) {
    return this.plans.setPlanActive(user, id, dto.isActive);
  }

  @Delete("plans/:id")
  @RequirePermission(["subscription_plans", "delete"])
  @ApiOperation({ summary: "Delete a plan nobody has bought (else switch it off)" })
  removePlan(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    return this.plans.removePlan(user, id);
  }

  // Trainers
  @Get("trainers")
  @RequirePermission(["trainers", "read"], ["memberships", "read"])
  @ApiOperation({ summary: "The coaches named on memberships" })
  listTrainers(@CurrentUser() user: UserResponseDto) {
    return this.trainers.list(user);
  }

  @Post("trainers")
  @RequirePermission(["trainers", "create"])
  createTrainer(@CurrentUser() user: UserResponseDto, @Body() dto: TrainerDto) {
    return this.trainers.save(user, null, dto);
  }

  @Put("trainers/:id")
  @RequirePermission(["trainers", "update"])
  updateTrainer(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: TrainerDto) {
    return this.trainers.save(user, id, dto);
  }

  @Delete("trainers/:id")
  @RequirePermission(["trainers", "delete"])
  removeTrainer(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    return this.trainers.remove(user, id);
  }

  // Payment methods
  @Get("payment-methods")
  @RequirePermission(["payment_methods", "read"], ["memberships", "read"], ["pos", "read"], ["invoices", "read"])
  @ApiOperation({ summary: "How people pay" })
  listMethods(@CurrentUser() user: UserResponseDto) {
    return this.money.listMethods(user);
  }

  @Post("payment-methods")
  @RequirePermission(["payment_methods", "create"])
  createMethod(@CurrentUser() user: UserResponseDto, @Body() dto: PaymentMethodDto) {
    return this.money.saveMethod(user, null, dto);
  }

  @Put("payment-methods/:id")
  @RequirePermission(["payment_methods", "update"])
  updateMethod(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: PaymentMethodDto) {
    return this.money.saveMethod(user, id, dto);
  }

  @Delete("payment-methods/:id")
  @RequirePermission(["payment_methods", "delete"])
  removeMethod(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    return this.money.removeMethod(user, id);
  }

  // Discounts
  @Get("discounts")
  @RequirePermission(["discounts", "read"], ["memberships", "read"], ["pos", "read"])
  @ApiOperation({ summary: "Discounts the desk may give" })
  listDiscounts(@CurrentUser() user: UserResponseDto) {
    return this.money.listDiscounts(user);
  }

  @Post("discounts")
  @RequirePermission(["discounts", "create"])
  createDiscount(@CurrentUser() user: UserResponseDto, @Body() dto: DiscountDto) {
    return this.money.saveDiscount(user, null, dto);
  }

  @Put("discounts/:id")
  @RequirePermission(["discounts", "update"])
  updateDiscount(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: DiscountDto) {
    return this.money.saveDiscount(user, id, dto);
  }

  @Delete("discounts/:id")
  @RequirePermission(["discounts", "delete"])
  removeDiscount(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    return this.money.removeDiscount(user, id);
  }
}
