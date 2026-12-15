import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { GymSettingsController } from "./gym-settings.controller";
import { GymSettingsService } from "./gym-settings.service";

@Module({
  imports: [DatabaseModule],
  controllers: [GymSettingsController],
  providers: [GymSettingsService],
})
export class GymSettingsModule {}
