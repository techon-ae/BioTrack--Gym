import { Module } from "@nestjs/common";
import { UsersController } from "./users.controller";
import { UsersService } from "./users.service";
import { CustomRolesService } from "./custom-roles.service";
import { UserAccessService } from "./user-access.service";

@Module({
  controllers: [UsersController],
  providers: [UsersService, CustomRolesService, UserAccessService],
  exports: [UsersService],
})
export class UsersModule {}

