import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { MailModule } from "../../common/mail/mail.module";
import { OrganizationModule } from "../organization/organization.module";
import { ReportFileService } from "./report-file.service";
import { ReportsController } from "./reports.controller";
import { ReportsService } from "./reports.service";
import { ReportDeliveryService } from "./schedules/report-delivery.service";
import { ReportSchedulesController } from "./schedules/report-schedules.controller";
import { ReportSchedulesScheduler } from "./schedules/report-schedules.scheduler";
import { ReportSchedulesService } from "./schedules/report-schedules.service";

/** Reports: questions asked of punches, employees and groups, with export and scheduled delivery. */
@Module({
  imports: [DatabaseModule, MailModule, OrganizationModule],
  controllers: [ReportsController, ReportSchedulesController],
  providers: [ReportsService, ReportFileService, ReportDeliveryService, ReportSchedulesService, ReportSchedulesScheduler],
  exports: [ReportsService],
})
export class ReportsModule {}
