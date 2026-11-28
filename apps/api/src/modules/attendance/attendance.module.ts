import { AttendanceFiltersService } from "./attendance-filters.service";
import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { RecalcQueueModule } from "../attendance-queue/recalc-queue.module";
import { AttendanceLiveModule } from "../attendance-live/attendance-live.module";
import { ShiftsModule } from "../shifts/shifts.module";
import { AttendanceController } from "./attendance.controller";
import { AttendanceService } from "./attendance.service";
import { AttendanceEngineService } from "./attendance-engine.service";
import { AttendanceInputsService } from "./attendance-inputs.service";
import { AttendanceQueueConsumer } from "./attendance-queue.consumer";

/**
 * Module 12, the attendance engine: turns punches into one daily_attendances row per
 * employee per day, in the background (AttendanceQueueConsumer) and on demand.
 */
@Module({
  imports: [DatabaseModule, RecalcQueueModule, ShiftsModule, AttendanceLiveModule],
  controllers: [AttendanceController],
  providers: [AttendanceFiltersService, AttendanceService, AttendanceEngineService, AttendanceInputsService, AttendanceQueueConsumer],
  exports: [AttendanceService],
})
export class AttendanceModule {}
