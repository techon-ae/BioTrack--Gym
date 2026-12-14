import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { DeviceIngestController } from "./device-ingest.controller";
import { PunchIngestService } from "./punch-ingest.service";
import { PunchEventsService } from "./punch-events.service";
import { PunchesController } from "./punches.controller";
import { PunchesService } from "./punches.service";

@Module({
  imports: [DatabaseModule],
  controllers: [DeviceIngestController, PunchesController],
  providers: [PunchesService, PunchIngestService, PunchEventsService],
  exports: [PunchEventsService, PunchesService],
})
export class PunchesModule {}
