import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { AccessRulesModule } from "../access-rules/access-rules.module";
import { DeviceUsersModule } from "../device-users/device-users.module";
import { MembersModule } from "../members/members.module";
import { PunchesModule } from "../punches/punches.module";
import { DeviceRealtimeService } from "./device-realtime.service";
import { DeviceSyncService } from "./device-sync.service";
import { TimmyWsService } from "./timmy-ws.service";

/** Two-way member sync, clock check and live punches for PULL terminals. */
@Module({
  imports: [DatabaseModule, MembersModule, PunchesModule, AccessRulesModule, DeviceUsersModule],
  providers: [DeviceSyncService, DeviceRealtimeService, TimmyWsService],
  exports: [DeviceSyncService, TimmyWsService],
})
export class DeviceSyncModule {}
