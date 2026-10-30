import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { ValidationPipe, Logger } from "@nestjs/common";
import cookieParser from "cookie-parser";
import { AppModule } from "./app.module";

async function bootstrap() {
  const logger = new Logger("Bootstrap");
  const app = await NestFactory.create(AppModule);

  // Parse HTTP-Only cookies
  const cookieMiddleware =
    typeof cookieParser === "function"
      ? cookieParser
      : (cookieParser as any).default;
  app.use(cookieMiddleware());

  // Global validation pipe for all DTOs
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Global API route prefix
  app.setGlobalPrefix("api");

  // CORS configuration (Allows browsers to send & receive cookies across origins)
  const allowedOrigins = [
    process.env.WEB_URL || "http://localhost:3000",
    "http://localhost:3000",
    "http://localhost:5173",
  ];

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  const port = process.env.API_PORT ? Number(process.env.API_PORT) : 4000;
  await app.listen(port);
  logger.log(`🚀 NestJS API running on: http://localhost:${port}/api`);
}

bootstrap();
