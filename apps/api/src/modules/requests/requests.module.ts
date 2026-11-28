import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { RecalcQueueModule } from "../attendance-queue/recalc-queue.module";
import { LeaveModule } from "../leave/leave.module";
import { RequestsController } from "./requests.controller";
import { RequestsService } from "./requests.service";
import { RequestAttachmentsController } from "./request-attachments.controller";
import { RequestAttachmentsService } from "./request-attachments.service";

@Module({
  imports: [DatabaseModule, RecalcQueueModule, LeaveModule],
  controllers: [RequestsController, RequestAttachmentsController],
  providers: [RequestsService, RequestAttachmentsService],
})
export class RequestsModule {}
