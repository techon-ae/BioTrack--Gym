import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createDbConnection, Database } from "@biometric/db";

@Injectable()
export class DatabaseService implements OnModuleInit {
  private readonly logger = new Logger(DatabaseService.name);
  public readonly db: Database;

  constructor(private readonly configService: ConfigService) {
    const databaseUrl = this.configService.get<string>(
      "DATABASE_URL",
      "postgresql://postgres:password123@localhost:5432/biometric?schema=public",
    );
    this.db = createDbConnection(databaseUrl);
  }

  async onModuleInit() {
    this.logger.log("Drizzle ORM database connection initialized");
  }
}

