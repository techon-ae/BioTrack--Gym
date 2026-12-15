import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { DeviceSyncModule } from "../device-sync/device-sync.module";
import { DeviceUsersModule } from "../device-users/device-users.module";
import { PunchesModule } from "../punches/punches.module";
import { DeviceCommandsController } from "./device-commands.controller";
import { DeviceCommandsService } from "./device-commands.service";

@Module({
  imports: [DatabaseModule, DeviceSyncModule, DeviceUsersModule, PunchesModule],
  controllers: [DeviceCommandsController],
  providers: [DeviceCommandsService],
  exports: [DeviceCommandsService],
})
export class DeviceCommandsModule {}
