import { Module } from "@nestjs/common";
import { UsersController } from "./users.controller";
import { UsersService } from "./users.service";
import { CustomRolesService } from "./custom-roles.service";
import { UserAccessService } from "./user-access.service";
import { UserPasswordService } from "./user-password.service";
import { AuthModule } from "../auth/auth.module";

@Module({
  imports: [AuthModule],
  controllers: [UsersController],
  providers: [UsersService, CustomRolesService, UserAccessService, UserPasswordService],
  exports: [UsersService, CustomRolesService],
})
export class UsersModule {}

