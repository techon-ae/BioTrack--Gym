import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { RecalcQueueModule } from "../attendance-queue/recalc-queue.module";
import { LeaveModule } from "../leave/leave.module";
import { ShiftsModule } from "../shifts/shifts.module";
import { ShiftChangeService } from "./shift-change.service";
import { AuthModule } from "../auth/auth.module";
import { MailModule } from "../../common/mail/mail.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { RequestNotifierService } from "./request-notifier.service";
import { RequestsController } from "./requests.controller";
import { RequestsService } from "./requests.service";
import { RequestAttachmentsController } from "./request-attachments.controller";
import { RequestAttachmentsService } from "./request-attachments.service";

@Module({
  imports: [DatabaseModule, RecalcQueueModule, LeaveModule, ShiftsModule, AuthModule, MailModule, NotificationsModule],
  controllers: [RequestsController, RequestAttachmentsController],
  providers: [RequestsService, RequestAttachmentsService, RequestNotifierService, ShiftChangeService],
  exports: [RequestsService],
})
export class RequestsModule {}
