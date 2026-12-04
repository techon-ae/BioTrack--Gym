import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { push_tokens, users, and, eq, inArray, errorText } from "@biometric/db";
import { DatabaseService } from "../../database/database.service";

/** Expo's delivery service passes messages on to Google and Apple. */
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export interface PushMessage {
  title: string;
  /** Kept free of names and details: it passes through outside services and shows on a locked phone. */
  body: string;
  /** Which screen the app opens when the message is tapped. */
  screen: "approvals" | "requests";
}

/** Notifications to phones. Off unless PUSH_NOTIFICATIONS=true, since messages leave the server. */
@Injectable()
export class PushService {
  private readonly log = new Logger(PushService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly config: ConfigService
  ) {}

  get enabled(): boolean {
    return this.config.get<string>("PUSH_NOTIFICATIONS") === "true";
  }

  async register(organizationId: string, userId: string, token: string, platform: string) {
    await this.databaseService.db
      .insert(push_tokens)
      .values({ organization_id: organizationId, user_id: userId, token, platform })
      .onConflictDoUpdate({ target: [push_tokens.organization_id, push_tokens.token], set: { user_id: userId, platform, updated_at: new Date() } });
  }

  async remove(organizationId: string, userId: string, token: string) {
    await this.databaseService.db
      .delete(push_tokens)
      .where(and(eq(push_tokens.organization_id, organizationId), eq(push_tokens.user_id, userId), eq(push_tokens.token, token)));
  }

  /** Sends to the active accounts given. Failures are logged and never thrown. */
  async send(organizationId: string, userIds: string[], message: PushMessage): Promise<void> {
    if (!this.enabled || userIds.length === 0) return;
    try {
      const phones = await this.databaseService.db
        .select({ token: push_tokens.token })
        .from(push_tokens)
        .innerJoin(users, eq(users.id, push_tokens.user_id))
        .where(and(eq(push_tokens.organization_id, organizationId), inArray(push_tokens.user_id, userIds), eq(users.is_active, true)));
      if (phones.length === 0) return;
      const response = await fetch(this.config.get<string>("EXPO_PUSH_URL")?.trim() || EXPO_PUSH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(phones.slice(0, 100).map((p) => ({ to: p.token, title: message.title, body: message.body, sound: "default", data: { screen: message.screen } }))),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) return this.log.warn(`Push service answered ${response.status}`);
      // Phones that removed the app are forgotten.
      const answer = (await response.json()) as { data?: { status: string; details?: { error?: string } }[] };
      const gone = phones.filter((_, i) => answer.data?.[i]?.details?.error === "DeviceNotRegistered").map((p) => p.token);
      if (gone.length) await this.databaseService.db.delete(push_tokens).where(and(eq(push_tokens.organization_id, organizationId), inArray(push_tokens.token, gone)));
    } catch (error) {
      this.log.warn(`Could not send notifications: ${errorText(error)}`);
    }
  }
}
