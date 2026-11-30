import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { AttendanceModule } from "../attendance/attendance.module";
import { DevicesModule } from "../devices/devices.module";
import { EmployeesModule } from "../employees/employees.module";
import { LeaveModule } from "../leave/leave.module";
import { OrganizationModule } from "../organization/organization.module";
import { PunchesModule } from "../punches/punches.module";
import { ReportsModule } from "../reports/reports.module";
import { RequestsModule } from "../requests/requests.module";
import { RulesModule } from "../rules/rules.module";
import { ShiftsModule } from "../shifts/shifts.module";
import { AssistantController } from "./assistant.controller";
import { AssistantService } from "./assistant.service";
import { AssistantToolsService } from "./assistant-tools.service";
import { GeminiClient } from "./gemini.client";
import { PersonFinderService } from "./person-finder.service";
import { PlaceFilterService } from "./place-filter.service";

/** The AI assistant (Google Gemini): reads through the other modules' own services, writes nothing of theirs. */
@Module({
  imports: [
    DatabaseModule,
    AttendanceModule,
    DevicesModule,
    EmployeesModule,
    LeaveModule,
    OrganizationModule,
    PunchesModule,
    ReportsModule,
    RequestsModule,
    RulesModule,
    ShiftsModule,
  ],
  controllers: [AssistantController],
  providers: [AssistantService, AssistantToolsService, PlaceFilterService, PersonFinderService, GeminiClient],
})
export class AssistantModule {}
