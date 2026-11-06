import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { PunchIngestService } from "./punch-ingest.service";

/** The shared ingest logic, imported by both the API (push, reads) and the worker (pull). */
@Module({
  imports: [DatabaseModule],
  providers: [PunchIngestService],
  exports: [PunchIngestService],
})
export class PunchCoreModule {}
