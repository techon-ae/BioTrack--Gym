import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { ShiftsModule } from "../shifts/shifts.module";
import { ReportsController } from "./reports.controller";
import { ReportsService } from "./reports.service";

/** Module 14, reports: questions asked of punches, daily attendance, requests, employees and groups. */
@Module({
  // ShiftsModule: PreviewService.dayCalendar, each person's weekends and holidays (leave balance).
  imports: [DatabaseModule, ShiftsModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
