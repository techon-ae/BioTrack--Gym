import { Module } from "@nestjs/common";
import { EmployeesService } from "./employees.service";
import { EmployeeGroupsService } from "./employee-groups.service";
import { EmployeesController } from "./employees.controller";

@Module({
  controllers: [EmployeesController],
  providers: [EmployeesService, EmployeeGroupsService],
  exports: [EmployeesService, EmployeeGroupsService],
})
export class EmployeesModule {}
