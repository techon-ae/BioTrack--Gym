import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createDbConnection, Database } from "@biometric/db";

@Injectable()
export class DatabaseService {
  private readonly logger = new Logger(DatabaseService.name);
  public readonly db: Database;

  constructor(private readonly configService: ConfigService) {
    // Runtime connection: the restricted `app` role, which PostgreSQL row-level security
    // applies to. DATABASE_URL (owner) stays reserved for migrations and seeding.
    const appUrl = this.configService.get<string>("APP_DATABASE_URL");
    const ownerUrl = this.configService.get<string>(
      "DATABASE_URL",
      "postgresql://postgres:password123@127.0.0.1:5432/biometric?schema=public",
    );

    this.db = createDbConnection(appUrl || ownerUrl, { tenantAware: Boolean(appUrl) });

    if (appUrl) {
      this.logger.log("Row-level security active (runtime role from APP_DATABASE_URL)");
    } else {
      this.logger.warn(
        "APP_DATABASE_URL is not set: connecting with DATABASE_URL, so row-level security is bypassed",
      );
    }
  }
}
