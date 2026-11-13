import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { DeviceIngestController } from "./device-ingest.controller";
import { PunchIngestService } from "./punch-ingest.service";
import { PunchesController } from "./punches.controller";
import { PunchesService } from "./punches.service";
import { WebClockService } from "./web-clock.service";

@Module({
  imports: [DatabaseModule],
  controllers: [DeviceIngestController, PunchesController],
  providers: [PunchesService, PunchIngestService, WebClockService],
})
export class PunchesModule {}
