import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { AccessRulesService } from "./access-rules.service";

@Module({
  imports: [DatabaseModule],
  providers: [AccessRulesService],
  exports: [AccessRulesService],
})
export class AccessRulesModule {}
