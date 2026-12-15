import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { AccessRulesModule } from "../access-rules/access-rules.module";
import { DeviceCommandsModule } from "../device-commands/device-commands.module";
import { DeviceSyncSignalModule } from "../device-sync/device-sync-signal";
import { AccessControlController } from "./access-control.controller";
import { AccessControlService } from "./access-control.service";
import { AreasService } from "./areas.service";
import { DoorsService } from "./doors.service";
import { TimezonesService } from "./timezones.service";

@Module({
  imports: [DatabaseModule, AccessRulesModule, DeviceCommandsModule, DeviceSyncSignalModule],
  controllers: [AccessControlController],
  providers: [AccessControlService, AreasService, DoorsService, TimezonesService],
})
export class AccessControlModule {}
