import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { RequestMethod, ValidationPipe } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { StripNulPipe } from "./common/pipes/strip-nul.pipe";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: (process.env.API_LOG_LEVELS ?? "error,warn").split(",").map((l) => l.trim()) as ("log" | "error" | "warn" | "debug" | "verbose")[], // API_LOG_LEVELS=error,warn,log shows device connection lines
  });

  // Behind nginx every request would otherwise appear to come from the proxy's IP, so the rate
  // limiter would be shared by all devices and users. TRUST_PROXY = number of proxies in front
  // (default 1 in production, 0 in local dev where clients connect directly).
  const proxyHops = Number(process.env.TRUST_PROXY ?? (process.env.NODE_ENV === "production" ? 1 : 0));
  if (proxyHops > 0) app.getHttpAdapter().getInstance().set("trust proxy", proxyHops);

  // Security headers. CSP is off because this server returns JSON and the Swagger UI
  // needs inline scripts; cross-origin resource loading stays allowed for the SPA.
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );

  // Parse HTTP-Only cookies
  const cookieMiddleware =
    typeof cookieParser === "function"
      ? cookieParser
      : (cookieParser as unknown as { default: typeof cookieParser }).default;
  app.use(cookieMiddleware());

  // Global validation pipe for all DTOs
  app.useGlobalPipes(
    new StripNulPipe(),
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Terminals post plain text (command results); everything else is JSON.
  // 5 MB: ZKTeco terminals upload face photos (base64) and punch backlogs as text (nginx allows 5 MB on /iclock/).
  app.useBodyParser("text", { type: ["text/*", "application/octet-stream"], limit: "5mb" });

  // Global API route prefix. The ZKTeco push routes are called by the devices themselves at
  // fixed root paths, so they stay outside the prefix.
  app.setGlobalPrefix("api", {
    exclude: [
      { path: "iclock/cdata", method: RequestMethod.ALL },
      { path: "iclock/getrequest", method: RequestMethod.ALL },
      { path: "iclock/devicecmd", method: RequestMethod.ALL },
      { path: "iclock/querydata", method: RequestMethod.ALL },
    ],
  });

  // Enable fast shutdown on Ctrl+C (SIGINT / SIGTERM)
  app.enableShutdownHooks();
  process.on("SIGINT", () => {
    app.close().then(() => process.exit(0));
  });
  process.on("SIGTERM", () => {
    app.close().then(() => process.exit(0));
  });

  // OpenAPI / Swagger Documentation
  const swaggerConfig = new DocumentBuilder()
    .setTitle("BioTrack API")
    .setDescription(
      "Enterprise Multi-Tenant Workforce Management & Biometric Attendance System API documentation with PostgreSQL Row-Level Security."
    )
    .setVersion("1.0")
    .addTag("Authentication", "Sign-in with email or username, passwords and sessions")
    .addTag("Organization Structure (Area A)", "Multi-branch management, branch-tied department hierarchy, and employee designations")
    .addTag("User & Role Management (Area B)", "Portal user account provisioning, RBAC role feature permission toggles & matrix, and audit logs")
    .addTag("Workforce Management (Area C)", "Employee directory, biometric device PINs, branch transfers, terminations, and employee groups")
    .addTag("Shifts & Scheduling (Area E)", "Breaks, time tables, shifts and shift assignments")
    .addTag("Payroll", "Salaries and how people are paid")
    .addTag("Rules & Holidays (Area E)", "Global, department and group rule sets: holidays, weekends, overtime, late and early rules, alert limits")
    .addTag("Alerts (Area E)", "Log of late, early-leave and absence alerts that were sent or tried")
    .addTag("Approvals (Area G)", "Manual logs, leave, overtime and training: add, approve, reject, revoke, with history")
    .addTag("Leave balances", "Yearly leave allowance per leave type, balances per person and HR adjustments")
    .addTag("Attendance", "Daily attendance worked out from punches, shifts, rules and approved requests; recalculation and day check")
    .addTag("Reports", "Transactional, daily, weekly, monthly and summary reports worked out from existing tables, with CSV export")
    .addTag("Biometric PINs", "The PIN each employee is known by on the machines, unknown PINs, and sending employees to machines")
    .addTag("Super Admin Console", "Master company provisioning, tenant lifecycle, and global system administration")
    .addTag("Device Push (ZKTeco)", "Endpoints called by ZKTeco terminals in push mode: handshake, command polling and result reports")
    .addTag("Health", "System and database health telemetry")
    .addTag("Face Check", "Face check at app punches: company setting, consent and punch pictures")
    .addTag("AI Assistant", "Read-only chat about the data the signed-in person may see")
    .addCookieAuth("access_token", {
      type: "apiKey",
      in: "cookie",
      name: "access_token",
      description: "Company tenant HTTP-Only session cookie",
    })
    .addCookieAuth("super_admin_token", {
      type: "apiKey",
      in: "cookie",
      name: "super_admin_token",
      description: "Super Admin master console HTTP-Only session cookie",
    })
    .addBearerAuth({
      type: "http",
      scheme: "bearer",
      bearerFormat: "JWT",
      description: "Bearer JWT token for API tools and client requests",
    })
    .build();

  // The API description lists every route, so a production server shows it only when asked to.
  const showApiDocs = process.env.API_DOCS ? process.env.API_DOCS === "true" : process.env.NODE_ENV !== "production";
  if (showApiDocs) {
    const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup("api/docs", app, swaggerDocument, {
      swaggerOptions: {
        persistAuthorization: true,
      },
      customSiteTitle: "BioTrack API Documentation",
    });
  }

  // CORS configuration (Allows browsers to send & receive cookies across origins)
  const allowedOrigins = [
    process.env.WEB_URL || "http://localhost:3000",
    "http://localhost:3000",
    "http://localhost:5173",
    // The phone app opened in a browser (`expo start --web`). Native builds send no origin.
    ...(process.env.NODE_ENV !== "production" ? ["http://localhost:8081"] : []),
  ];

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  const port = process.env.API_PORT ? Number(process.env.API_PORT) : 4000;
  await app.listen(port, "0.0.0.0");

  console.log(`
  ════════════════════════════════════════════════════════════════
  🚀 BIOTRACK — SYSTEM OPERATIONAL
  ════════════════════════════════════════════════════════════════
  ➜ Frontend App:    http://localhost:3000
  ➜ Backend API:     http://localhost:${port}/api
  ➜ Swagger Docs:    ${showApiDocs ? `http://localhost:${port}/api/docs` : "off (set API_DOCS=true)"}
  ➜ Health Check:    http://localhost:${port}/api/health
 
  ════════════════════════════════════════════════════════════════
  `);
}

bootstrap();
