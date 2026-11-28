import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { UsersModule } from "../users/users.module";
import { OrganizationController } from "./organization.controller";
import { BranchesService } from "./branches.service";
import { DepartmentsService } from "./departments.service";
import { DesignationsService } from "./designations.service";

@Module({
  imports: [DatabaseModule, UsersModule],
  controllers: [OrganizationController],
  providers: [BranchesService, DepartmentsService, DesignationsService],
  exports: [BranchesService, DepartmentsService, DesignationsService],
})
export class OrganizationModule {}
