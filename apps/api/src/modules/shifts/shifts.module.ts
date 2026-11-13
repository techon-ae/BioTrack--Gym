import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { RecalcQueueModule } from "../attendance-queue/recalc-queue.module";
import { ShiftsController } from "./shifts.controller";
import { ShiftsService } from "./shifts.service";
import { AssignmentsService } from "./assignments.service";
import { PreviewService } from "./preview.service";
import { RosterService } from "./roster.service";
import { RosterLockScheduler } from "./roster-lock.scheduler";
import { RosterLockInterceptor } from "./roster-lock.interceptor";
import { ShiftAuditService } from "./shift-audit.service";

@Module({
  imports: [DatabaseModule, RecalcQueueModule],
  controllers: [ShiftsController],
  providers: [
    ShiftsService,
    AssignmentsService,
    PreviewService,
    RosterService,
    RosterLockScheduler,
    RosterLockInterceptor,
    ShiftAuditService,
  ],
  exports: [ShiftsService, AssignmentsService, PreviewService, RosterService],
})
export class ShiftsModule {}
