import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../../database/database.module";
import { PunchCoreModule } from "../punch-core.module";
import { PullSchedulerService } from "./pull-scheduler.service";
import { ZktecoPullDriver } from "./zkteco-pull.driver";

@Module({
  imports: [DatabaseModule, PunchCoreModule],
  providers: [ZktecoPullDriver, PullSchedulerService],
  exports: [PullSchedulerService],
})
export class PullModule {}
