import { Module } from "@nestjs/common";
import { GymSetupController } from "./gym-setup.controller";
import { PlansService } from "./plans.service";
import { PaymentsSetupService } from "./payments-setup.service";
import { TrainersService } from "./trainers.service";

@Module({
  controllers: [GymSetupController],
  providers: [PlansService, PaymentsSetupService, TrainersService],
  exports: [PlansService, PaymentsSetupService, TrainersService],
})
export class GymSetupModule {}
