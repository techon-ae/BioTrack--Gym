import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { FaceEngineClient } from "./face-engine.client";
import { FaceRetentionService } from "./face-retention.service";
import { FaceController } from "./face.controller";
import { FaceService } from "./face.service";

@Module({
  imports: [DatabaseModule],
  controllers: [FaceController],
  providers: [FaceService, FaceEngineClient, FaceRetentionService],
  exports: [FaceService],
})
export class FaceModule {}
