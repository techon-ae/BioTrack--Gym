import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { DeviceUsersModule } from "../device-users/device-users.module";
import { DevicesController } from "./devices.controller";
import { DevicesService } from "./devices.service";

@Module({
  imports: [DatabaseModule, DeviceUsersModule],
  controllers: [DevicesController],
  providers: [DevicesService],
  exports: [DevicesService],
})
export class DevicesModule {}
