import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { RulesController } from "./rules.controller";
import { RulesService } from "./rules.service";
import { HolidaysService } from "./holidays.service";

@Module({
  imports: [DatabaseModule],
  controllers: [RulesController],
  providers: [RulesService, HolidaysService],
  exports: [RulesService],
})
export class RulesModule {}
