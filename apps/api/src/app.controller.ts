import { Controller, Get } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";
import { sql } from "@biometric/db";
import type { HealthResponse } from "@biometric/shared";
import { DatabaseService } from "./database/database.service";

@ApiTags("Health")
@Controller()
export class AppController {
  constructor(private readonly databaseService: DatabaseService) {}

  @Get("health")
  @ApiOperation({
    summary: "Service & Database Health Telemetry",
    description: "Performs active ping against PostgreSQL and measures roundtrip latency.",
  })
  @ApiResponse({
    status: 200,
    description: "System and database are healthy and operational",
  })
  async getHealth(): Promise<HealthResponse> {
    let dbStatus: "connected" | "disconnected" = "connected";
    let latencyMs = 0;
    const start = Date.now();

    try {
      await this.databaseService.db.execute(sql`SELECT 1`);
      latencyMs = Date.now() - start;
    } catch {
      dbStatus = "disconnected";
    }

    return {
      status: dbStatus === "connected" ? "ok" : "error",
      service: "BioTrack Gym API (NestJS)",
      timestamp: new Date().toISOString(),
      database: {
        status: dbStatus,
        latencyMs: dbStatus === "connected" ? latencyMs : undefined,
      },
    };
  }
}

