import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { AttendanceModule } from "../attendance/attendance.module";
import { DevicesModule } from "../devices/devices.module";
import { EmployeesModule } from "../employees/employees.module";
import { LeaveModule } from "../leave/leave.module";
import { RequestsModule } from "../requests/requests.module";
import { ShiftsModule } from "../shifts/shifts.module";
import { AssistantController } from "./assistant.controller";
import { AssistantService } from "./assistant.service";
import { AssistantToolsService } from "./assistant-tools.service";
import { GeminiClient } from "./gemini.client";

/** The AI assistant (Google Gemini): reads through the other modules' own services, writes nothing of theirs. */
@Module({
  imports: [DatabaseModule, AttendanceModule, DevicesModule, EmployeesModule, LeaveModule, RequestsModule, ShiftsModule],
  controllers: [AssistantController],
  providers: [AssistantService, AssistantToolsService, GeminiClient],
})
export class AssistantModule {}
