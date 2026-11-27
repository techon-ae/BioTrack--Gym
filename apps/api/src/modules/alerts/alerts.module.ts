import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { MailModule } from "../../common/mail/mail.module";
import { AlertRunnerService } from "./alert-runner.service";
import { AlertsController } from "./alerts.controller";
import { AlertsScheduler } from "./alerts.scheduler";
import { AlertsService } from "./alerts.service";

@Module({
  imports: [DatabaseModule, MailModule],
  controllers: [AlertsController],
  providers: [AlertsService, AlertRunnerService, AlertsScheduler],
})
export class AlertsModule {}
