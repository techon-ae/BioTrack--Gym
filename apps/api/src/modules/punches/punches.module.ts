import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { FaceModule } from "../face/face.module";
import { AppPunchSettingsController } from "./app-settings.controller";
import { DeviceIngestController } from "./device-ingest.controller";
import { PunchIngestService } from "./punch-ingest.service";
import { PunchEventsService } from "./punch-events.service";
import { PunchesController } from "./punches.controller";
import { PunchesService } from "./punches.service";
import { WebClockService } from "./web-clock.service";

@Module({
  imports: [DatabaseModule, FaceModule],
  controllers: [DeviceIngestController, PunchesController, AppPunchSettingsController],
  providers: [PunchesService, PunchIngestService, WebClockService, PunchEventsService],
  exports: [PunchEventsService, PunchesService],
})
export class PunchesModule {}
