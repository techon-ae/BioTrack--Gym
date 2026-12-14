import { Module } from "@nestjs/common";
import { OrganizationModule } from "../organization/organization.module";
import { MembershipsController } from "./memberships.controller";
import { MembershipsService } from "./memberships.service";
import { MembershipActionsService } from "./membership-actions.service";
import { MembershipFilesService } from "./membership-files.service";

@Module({
  imports: [OrganizationModule],
  controllers: [MembershipsController],
  providers: [MembershipsService, MembershipActionsService, MembershipFilesService],
})
export class MembershipsModule {}
