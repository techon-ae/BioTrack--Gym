import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { EmployeesModule } from "../employees/employees.module";
import { DeviceSyncService } from "./device-sync.service";

/** Two-way employee sync with PULL terminals; see DeviceSyncService. */
@Module({
  imports: [DatabaseModule, EmployeesModule],
  providers: [DeviceSyncService],
})
export class DeviceSyncModule {}
