import { DeviceUsersModule } from "../device-users/device-users.module";
import { Module } from "@nestjs/common";
import { RecalcQueueModule } from "../attendance-queue/recalc-queue.module";
import { EmployeesService } from "./employees.service";
import { EmployeeGroupsService } from "./employee-groups.service";
import { EmployeePhotoService } from "./employee-photo.service";
import { EmployeesController } from "./employees.controller";
import { EmployeesImportController } from "./employees-import.controller";
import { EmployeesImportService } from "./employees-import.service";

@Module({
  imports: [RecalcQueueModule, DeviceUsersModule],
  // The import controller comes first, so "employees/import" is not read as an employee id.
  controllers: [EmployeesImportController, EmployeesController],
  providers: [EmployeesService, EmployeeGroupsService, EmployeePhotoService, EmployeesImportService],
  exports: [EmployeesService, EmployeeGroupsService],
})
export class EmployeesModule {}
