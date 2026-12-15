import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { DeviceCommandsModule } from "../device-commands/device-commands.module";
import { DeviceSyncModule } from "../device-sync/device-sync.module";
import { DeviceUsersModule } from "../device-users/device-users.module";
import { PunchesModule } from "../punches/punches.module";
import { DevicePushController } from "./device-push.controller";
import { DevicePushService } from "./device-push.service";

@Module({
  imports: [DatabaseModule, DeviceCommandsModule, DeviceSyncModule, DeviceUsersModule, PunchesModule],
  controllers: [DevicePushController],
  providers: [DevicePushService],
})
export class DevicePushModule {}
