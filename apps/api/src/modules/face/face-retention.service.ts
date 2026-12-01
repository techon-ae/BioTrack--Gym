import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { errorText, punch_face_checks, and, sql } from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { FaceService } from "./face.service";

const EVERY_MS = 60 * 60 * 1000;

/** Deletes punch pictures older than FACE_SELFIE_DAYS, for every company. Results and scores stay. */
@Injectable()
export class FaceRetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FaceRetentionService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly face: FaceService
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.purge(), EVERY_MS);
    this.timer.unref();
    void this.purge();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async purge() {
    try {
      await this.databaseService.db
        .update(punch_face_checks)
        .set({ selfie: null })
        .where(
          and(
            sql`${punch_face_checks.selfie} IS NOT NULL`,
            sql`${punch_face_checks.created_at} < now() - make_interval(days => ${this.face.selfieDays})`
          )
        );
    } catch (error) {
      this.logger.error(`Old punch pictures were not deleted: ${errorText(error)}`);
    }
  }
}
