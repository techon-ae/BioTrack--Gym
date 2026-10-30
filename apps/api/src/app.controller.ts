import { Controller, Get } from "@nestjs/common";
import type { HealthResponse } from "@biometric/shared";

@Controller()
export class AppController {
  @Get("health")
  getHealth(): HealthResponse {
    return {
      status: "ok",
      service: "Biometric API (NestJS)",
      timestamp: new Date().toISOString(),
    };
  }
}

