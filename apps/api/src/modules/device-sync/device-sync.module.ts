import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { EmployeesModule } from "../employees/employees.module";
import { PunchesModule } from "../punches/punches.module";
import { DeviceRealtimeService } from "./device-realtime.service";
import { DeviceSyncService } from "./device-sync.service";
import { TimmyWsService } from "./timmy-ws.service";

/** Two-way employee sync, clock check and live punches for PULL terminals. */
@Module({
  imports: [DatabaseModule, EmployeesModule, PunchesModule],
  providers: [DeviceSyncService, DeviceRealtimeService, TimmyWsService],
  exports: [DeviceSyncService],
})
export class DeviceSyncModule {}
