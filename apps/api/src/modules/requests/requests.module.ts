import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { RequestsController } from "./requests.controller";
import { RequestsService } from "./requests.service";
import { AttendanceRecalcService } from "./attendance-recalc.service";

@Module({
  imports: [DatabaseModule],
  controllers: [RequestsController],
  providers: [RequestsService, AttendanceRecalcService],
  exports: [AttendanceRecalcService],
})
export class RequestsModule {}
