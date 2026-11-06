import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { OrganizationController } from "./organization.controller";
import { BranchesService } from "./branches.service";
import { DepartmentsService } from "./departments.service";
import { DesignationsService } from "./designations.service";

@Module({
  imports: [DatabaseModule],
  controllers: [OrganizationController],
  providers: [BranchesService, DepartmentsService, DesignationsService],
  exports: [BranchesService, DepartmentsService, DesignationsService],
})
export class OrganizationModule {}
