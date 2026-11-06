import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { Logger } from "@nestjs/common";
import { WorkerModule } from "./worker.module";

/**
 * Entry point of the pull worker (`node dist/worker.js`). Same code base and database as the
 * API, but it serves no HTTP: it only polls PULL devices. Run as many copies as needed.
 */
async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();
  new Logger("Worker").log("Punch pull worker is running");
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
