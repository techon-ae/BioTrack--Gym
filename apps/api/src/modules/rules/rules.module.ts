import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { RecalcQueueModule } from "../attendance-queue/recalc-queue.module";
import { RulesController } from "./rules.controller";
import { RulesService } from "./rules.service";
import { HolidaysService } from "./holidays.service";

@Module({
  imports: [DatabaseModule, RecalcQueueModule],
  controllers: [RulesController],
  providers: [RulesService, HolidaysService],
  exports: [RulesService, HolidaysService],
})
export class RulesModule {}
