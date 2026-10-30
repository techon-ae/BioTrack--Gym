import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { ValidationPipe, Logger } from "@nestjs/common";
import { AppModule } from "./app.module";

async function bootstrap() {
  const logger = new Logger("Bootstrap");
  const app = await NestFactory.create(AppModule);

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Global API route prefix
  app.setGlobalPrefix("api");

  // CORS configuration
  const webUrl = process.env.WEB_URL || "http://localhost:3000";
  app.enableCors({
    origin: [webUrl, "http://localhost:3000", "http://localhost:5173"],
    credentials: true,
  });

  const port = process.env.API_PORT ? Number(process.env.API_PORT) : 4000;
  await app.listen(port);
  logger.log(`🚀 NestJS API server running on: http://localhost:${port}/api`);
}

bootstrap();
