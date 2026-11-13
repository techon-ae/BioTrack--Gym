import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { DeviceUsersModule } from "../device-users/device-users.module";
import { DevicePushController } from "./device-push.controller";
import { DevicePushService } from "./device-push.service";

@Module({
  imports: [DatabaseModule, DeviceUsersModule],
  controllers: [DevicePushController],
  providers: [DevicePushService],
})
export class DevicePushModule {}
