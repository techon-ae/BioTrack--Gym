import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { DeviceIngestController } from "./device-ingest.controller";
import { PunchCoreModule } from "./punch-core.module";
import { PunchesController } from "./punches.controller";
import { PunchesService } from "./punches.service";

@Module({
  imports: [DatabaseModule, PunchCoreModule],
  controllers: [DeviceIngestController, PunchesController],
  providers: [PunchesService],
})
export class PunchesModule {}
