import { Injectable } from "@nestjs/common";
import { audit_logs } from "@biometric/db";
import { DatabaseService } from "../../database/database.service";

/**
 * Writes one audit_logs row for every change to breaks, time tables, shifts and assignments, so
 * "who changed this, when, and from what to what" can always be answered. Like the other audit
 * writers, a failure here never blocks the action itself.
 */
@Injectable()
export class ShiftAuditService {
  constructor(private readonly databaseService: DatabaseService) {}

  async record(entry: {
    organizationId: string;
    userId: string | null;
    action: string;
    entity: string;
    entityId?: string | null;
    details?: Record<string, unknown> | null;
  }) {
    try {
      await this.databaseService.db.insert(audit_logs).values({
        organization_id: entry.organizationId,
        user_id: entry.userId,
        action: entry.action,
        entity: entry.entity,
        entity_id: entry.entityId ?? null,
        details: entry.details ?? null,
      });
    } catch (err) {
      console.warn("Could not record shift audit log:", err);
    }
  }
}
