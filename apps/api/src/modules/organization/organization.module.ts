import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { UsersModule } from "../users/users.module";
import { OrganizationController } from "./organization.controller";
import { BranchesService } from "./branches.service";
import { DepartmentsService } from "./departments.service";
import { DesignationsService } from "./designations.service";
import { CompanyProfileController } from "./company-profile.controller";
import { CompanyProfileService } from "./company-profile.service";

@Module({
  imports: [DatabaseModule, UsersModule],
  controllers: [OrganizationController, CompanyProfileController],
  providers: [BranchesService, DepartmentsService, DesignationsService, CompanyProfileService],
  exports: [BranchesService, DepartmentsService, DesignationsService, CompanyProfileService],
})
export class OrganizationModule {}
