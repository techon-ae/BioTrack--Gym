import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { RecalcQueueModule } from "../attendance-queue/recalc-queue.module";
import { RequestsController } from "./requests.controller";
import { RequestsService } from "./requests.service";

@Module({
  imports: [DatabaseModule, RecalcQueueModule],
  controllers: [RequestsController],
  providers: [RequestsService],
})
export class RequestsModule {}
