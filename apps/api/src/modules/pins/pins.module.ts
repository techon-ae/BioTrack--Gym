import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { DeviceUsersModule } from "../device-users/device-users.module";
import { MachinesService } from "./machines.service";
import { PinsController } from "./pins.controller";
import { PinsService } from "./pins.service";

@Module({
  imports: [DatabaseModule, DeviceUsersModule],
  controllers: [PinsController],
  providers: [PinsService, MachinesService],
})
export class PinsModule {}
