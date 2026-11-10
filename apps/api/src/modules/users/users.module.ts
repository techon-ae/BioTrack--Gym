import { Module } from "@nestjs/common";
import { UsersController } from "./users.controller";
import { UsersService } from "./users.service";
import { CustomRolesService } from "./custom-roles.service";

@Module({
  controllers: [UsersController],
  providers: [UsersService, CustomRolesService],
  exports: [UsersService],
})
export class UsersModule {}

