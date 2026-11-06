import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DatabaseModule } from "./database/database.module";
import { PullModule } from "./modules/punches/pull/pull.module";

/** The background worker process: no HTTP server, only the pull loop. */
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: ".env" }), DatabaseModule, PullModule],
})
export class WorkerModule {}
