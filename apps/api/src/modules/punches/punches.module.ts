import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { DeviceIngestController } from "./device-ingest.controller";
import { PunchesController } from "./punches.controller";
import { PunchIngestService } from "./punch-ingest.service";
import { PunchesService } from "./punches.service";

@Module({
  imports: [DatabaseModule],
  controllers: [DeviceIngestController, PunchesController],
  providers: [PunchIngestService, PunchesService],
})
export class PunchesModule {}
