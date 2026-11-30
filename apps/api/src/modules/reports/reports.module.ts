import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { MailModule } from "../../common/mail/mail.module";
import { ShiftsModule } from "../shifts/shifts.module";
import { OrganizationModule } from "../organization/organization.module";
import { ReportFileService } from "./report-file.service";
import { ReportsController } from "./reports.controller";
import { ReportsService } from "./reports.service";
import { ReportDeliveryService } from "./schedules/report-delivery.service";
import { ReportSchedulesController } from "./schedules/report-schedules.controller";
import { ReportSchedulesScheduler } from "./schedules/report-schedules.scheduler";
import { ReportSchedulesService } from "./schedules/report-schedules.service";

/** Module 14, reports: questions asked of punches, daily attendance, requests, employees and groups. */
@Module({
  // ShiftsModule: PreviewService.dayCalendar, each person's weekends and holidays (leave balance).
  imports: [DatabaseModule, ShiftsModule, MailModule, OrganizationModule],
  controllers: [ReportsController, ReportSchedulesController],
  providers: [ReportsService, ReportFileService, ReportDeliveryService, ReportSchedulesService, ReportSchedulesScheduler],
  exports: [ReportsService],
})
export class ReportsModule {}
