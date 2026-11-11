import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { AlertMailerService } from "./alert-mailer.service";
import { AlertRunnerService } from "./alert-runner.service";
import { AlertsController } from "./alerts.controller";
import { AlertsScheduler } from "./alerts.scheduler";
import { AlertsService } from "./alerts.service";

@Module({
  imports: [DatabaseModule],
  controllers: [AlertsController],
  providers: [AlertsService, AlertRunnerService, AlertMailerService, AlertsScheduler],
})
export class AlertsModule {}
