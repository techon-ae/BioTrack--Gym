import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { ReportsController } from "./reports.controller";
import { ReportsService } from "./reports.service";

/** Module 14, reports: questions asked of punches, daily attendance, requests, employees and groups. */
@Module({
  imports: [DatabaseModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
