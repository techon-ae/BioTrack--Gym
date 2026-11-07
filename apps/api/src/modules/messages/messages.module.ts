import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { MessageAudienceService } from "./message-audience.service";
import { MessagesController } from "./messages.controller";
import { MessagesService } from "./messages.service";

@Module({
  imports: [DatabaseModule],
  controllers: [MessagesController],
  providers: [MessagesService, MessageAudienceService],
  exports: [MessagesService],
})
export class MessagesModule {}
