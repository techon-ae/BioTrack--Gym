import { DeviceUsersModule } from "../device-users/device-users.module";
import { Module } from "@nestjs/common";
import { MembersService } from "./members.service";
import { MemberGroupsService } from "./member-groups.service";
import { MemberPhotoService } from "./member-photo.service";
import { MembersController } from "./members.controller";
import { MembersImportController } from "./members-import.controller";
import { MembersImportService } from "./members-import.service";

@Module({
  imports: [DeviceUsersModule],
  // The import controller comes first, so "members/import" is not read as a member id.
  controllers: [MembersImportController, MembersController],
  providers: [MembersService, MemberGroupsService, MemberPhotoService, MembersImportService],
  exports: [MembersService, MemberGroupsService],
})
export class MembersModule {}
