import { Module } from "@nestjs/common";
import { GymSetupController } from "./gym-setup.controller";
import { PlansService } from "./plans.service";
import { PaymentsSetupService } from "./payments-setup.service";

@Module({
  controllers: [GymSetupController],
  providers: [PlansService, PaymentsSetupService],
  exports: [PlansService, PaymentsSetupService],
})
export class GymSetupModule {}
