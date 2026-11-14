import { DeviceUsersModule } from "../device-users/device-users.module";
import { Module } from "@nestjs/common";
import { RecalcQueueModule } from "../attendance-queue/recalc-queue.module";
import { EmployeesService } from "./employees.service";
import { EmployeeGroupsService } from "./employee-groups.service";
import { EmployeePhotoService } from "./employee-photo.service";
import { EmployeesController } from "./employees.controller";

@Module({
  imports: [RecalcQueueModule, DeviceUsersModule],
  controllers: [EmployeesController],
  providers: [EmployeesService, EmployeeGroupsService, EmployeePhotoService],
  exports: [EmployeesService, EmployeeGroupsService],
})
export class EmployeesModule {}
