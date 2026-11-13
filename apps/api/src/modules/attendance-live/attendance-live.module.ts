import { Module } from "@nestjs/common";
import { AttendanceEventsService } from "./attendance-events.service";
import { AttendanceLiveController } from "./attendance-live.controller";
import { AttendanceLiveService } from "./attendance-live.service";

/**
 * Live attendance updates: the event bus the engine reports to, and the
 * Server-Sent Events routes browsers listen on.
 */
@Module({
  controllers: [AttendanceLiveController],
  providers: [AttendanceEventsService, AttendanceLiveService],
  exports: [AttendanceEventsService],
})
export class AttendanceLiveModule {}
