import { Injectable } from "@nestjs/common";
import { device_users, and, eq, sql } from "@biometric/db";
import { admsFacePhoto, admsUserDelete, admsUserUpsert, pinDeviceProblem } from "@biometric/shared";
import type { DbOrTx } from "../../common/utils/db-or-tx";

/** Machines that connect out to us cannot be sent users by our pull library yet (node-zklib 1.3 has no setUser). */
export const PULL_LIMIT = "This machine type cannot receive members from the software yet. Add them on the machine.";

/** Command parts (the id is `command_seq * 10 + part`). Messages use parts 0 and 1, so ids never collide. */
export const USER_PART = { DELETE_OLD: 5, UPSERT: 6, DELETE: 7, PHOTO: 8 } as const;
export const isUserPart = (part: number) => part >= USER_PART.DELETE_OLD && part <= USER_PART.PHOTO;

/** Sends per poll, and tries before a silent machine counts as failed. */
const ROWS_PER_POLL = 20;
const MAX_ATTEMPTS = 5;
/** Face photos per poll: each is up to ~1.3 MB of base64, so keep one reply small. */
const PHOTOS_PER_POLL = 2;

export interface UserCommand {
  id: number;
  line: string;
}

/**
 * Keeps each machine's user list in step with the members: active people are on every
 * machine of their branch that has "send members" switched on; leavers are removed.
 *
 * `device_users` holds one row per member per machine. A change takes a new `command_seq`
 * (latest wins), so a late answer about an older change is ignored. Callers pass their own
 * transaction, so a member change and its machine updates are saved together.
 */
@Injectable()
export class DeviceUsersService {
  /** Work out which machines these members should be on, and queue the differences. */
  async planMembers(db: DbOrTx, organizationId: string, memberIds: string[]): Promise<void> {
    if (memberIds.length === 0) return;
    const ids = sql.join(
      memberIds.map((id) => sql`${id}::uuid`),
      sql`, `
    );

    // 1. Add or update the people who should be on a machine.
    await db.execute(sql`
      INSERT INTO device_users (organization_id, device_id, member_id, pin, name, wanted, state, last_error)
      SELECT e.organization_id, d.id, e.id, e.device_pin, left(concat_ws(' ', e.first_name, e.last_name), 100), 'PRESENT',
             CASE WHEN d.connection_mode = 'PULL' THEN 'UNSUPPORTED' ELSE 'PENDING' END,
             CASE WHEN d.connection_mode = 'PULL' THEN ${PULL_LIMIT} END
      FROM members e
      JOIN devices d ON d.organization_id = e.organization_id AND d.branch_id = e.branch_id
                    AND d.is_active AND d.sync_users
      WHERE e.organization_id = ${organizationId}::uuid AND e.id IN (${ids}) AND e.status = 'ACTIVE'
        AND NOT EXISTS (SELECT 1 FROM device_users b WHERE b.device_id = d.id AND b.member_id = e.id AND b.access_blocked)
      ON CONFLICT (device_id, member_id) DO UPDATE SET
        previous_pin = CASE
          WHEN device_users.pin = excluded.pin THEN device_users.previous_pin
          WHEN device_users.state = 'UNSUPPORTED' THEN device_users.previous_pin
          WHEN device_users.wanted = 'ABSENT' AND device_users.state = 'DONE' THEN NULL
          WHEN device_users.state = 'DONE' THEN device_users.pin
          ELSE coalesce(device_users.previous_pin, device_users.pin)
        END,
        -- A new PIN, or a person put back on the machine, needs the face photo again.
        photo_sent_at = CASE WHEN device_users.pin IS DISTINCT FROM excluded.pin OR device_users.wanted <> 'PRESENT'
                             THEN NULL ELSE device_users.photo_sent_at END,
        pin = excluded.pin, name = excluded.name, wanted = 'PRESENT', state = excluded.state,
        last_error = excluded.last_error, command_seq = nextval('device_user_cmd_seq'), attempts = 0,
        lease_until = NULL, not_before = now(), done_at = NULL, updated_at = now()
      WHERE device_users.pin IS DISTINCT FROM excluded.pin
         OR device_users.name IS DISTINCT FROM excluded.name
         OR device_users.wanted <> 'PRESENT'
         OR device_users.state = 'FAILED'
         OR (device_users.state = 'UNSUPPORTED') <> (excluded.state = 'UNSUPPORTED')
    `);

    // 2. Everyone else of these members comes off the machines: rows that never reached a
    // machine are simply dropped, the rest get a delete command.
    const notWanted = sql`
      device_users.organization_id = ${organizationId}::uuid AND device_users.member_id IN (${ids})
      AND (device_users.access_blocked OR NOT EXISTS (
        SELECT 1 FROM members e JOIN devices d ON d.organization_id = e.organization_id AND d.branch_id = e.branch_id
                                              AND d.is_active AND d.sync_users
        WHERE e.id = device_users.member_id AND d.id = device_users.device_id AND e.status = 'ACTIVE'
      ))`;
    await db.execute(sql`DELETE FROM device_users WHERE ${notWanted} AND state = 'UNSUPPORTED'`);
    await db.execute(sql`
      UPDATE device_users SET wanted = 'ABSENT', state = 'PENDING', command_seq = nextval('device_user_cmd_seq'),
        attempts = 0, lease_until = NULL, not_before = now(), last_error = NULL, done_at = NULL, updated_at = now()
      WHERE ${notWanted} AND wanted = 'PRESENT'
    `);
  }

  /** Bring one machine in step: everyone of its branch, plus anyone it holds who no longer belongs. */
  async planDevice(db: DbOrTx, organizationId: string, deviceId: string): Promise<void> {
    const rows = await db.execute<{ id: string }>(sql`
      SELECT e.id FROM members e JOIN devices d ON d.id = ${deviceId}::uuid AND d.branch_id = e.branch_id
      WHERE e.organization_id = ${organizationId}::uuid AND e.status = 'ACTIVE'
      UNION
      SELECT member_id FROM device_users WHERE device_id = ${deviceId}::uuid
    `);
    await this.planMembers(db, organizationId, rows.rows.map((r) => r.id));
  }

  /** Send everyone again, e.g. after the machine was reset. */
  async resendDevice(db: DbOrTx, organizationId: string, deviceId: string): Promise<void> {
    await db
      .update(device_users)
      .set({
        state: sql`CASE WHEN ${device_users.state} = 'UNSUPPORTED' THEN 'UNSUPPORTED' ELSE 'PENDING' END`,
        command_seq: sql`nextval('device_user_cmd_seq')`,
        attempts: 0,
        lease_until: null,
        not_before: sql`now()`,
        updated_at: sql`now()`,
      })
      .where(and(eq(device_users.organization_id, organizationId), eq(device_users.device_id, deviceId)));
    await this.planDevice(db, organizationId, deviceId);
  }

  /** Stop managing a machine's users: forget our rows, leave the machine as it is. */
  async forgetDevice(db: DbOrTx, organizationId: string, deviceId: string): Promise<void> {
    await db
      .delete(device_users)
      .where(and(eq(device_users.organization_id, organizationId), eq(device_users.device_id, deviceId)));
  }

  /**
   * Claims this machine's due rows and turns them into ZKTeco ADMS commands. A PIN this
   * machine type cannot take is marked UNSUPPORTED with the reason instead of being sent.
   */
  async claimAdmsCommands(db: DbOrTx, deviceId: string): Promise<UserCommand[]> {
    await db.execute(sql`
      UPDATE device_users SET state = 'FAILED', last_error = 'The machine did not answer.', lease_until = NULL, updated_at = now()
      WHERE device_id = ${deviceId}::uuid AND state = 'SENT' AND lease_until < now() AND attempts >= ${MAX_ATTEMPTS}
    `);
    const claimed = await db.execute<{
      id: string;
      pin: string;
      previous_pin: string | null;
      name: string;
      wanted: "PRESENT" | "ABSENT";
      command_seq: string;
    }>(sql`
      UPDATE device_users u SET state = 'SENT', lease_until = now() + interval '5 minutes',
        attempts = u.attempts + 1, updated_at = now()
      WHERE u.id IN (
        SELECT id FROM device_users
        WHERE device_id = ${deviceId}::uuid AND not_before <= now() AND attempts < ${MAX_ATTEMPTS}
          AND (state = 'PENDING' OR (state IN ('SENT', 'FAILED') AND (lease_until IS NULL OR lease_until < now())))
        ORDER BY updated_at
        LIMIT ${ROWS_PER_POLL}
        FOR UPDATE SKIP LOCKED
      )
      RETURNING u.id, u.pin, u.previous_pin, u.name, u.wanted, u.command_seq::text
    `);

    const commands: UserCommand[] = [];
    const unsupported: { id: string; reason: string }[] = [];
    for (const row of claimed.rows) {
      const seq = Number(row.command_seq);
      const id = (part: number) => seq * 10 + part;
      if (row.wanted === "PRESENT") {
        const problem = pinDeviceProblem(row.pin, "ZKTECO_ADMS");
        if (problem) {
          unsupported.push({ id: row.id, reason: `User ID ${row.pin}: ${problem}` });
          continue;
        }
      }
      if (row.previous_pin && row.previous_pin !== row.pin) {
        commands.push({ id: id(USER_PART.DELETE_OLD), line: admsUserDelete(row.previous_pin) });
      }
      commands.push(
        row.wanted === "PRESENT"
          ? { id: id(USER_PART.UPSERT), line: admsUserUpsert(row.pin, row.name) }
          : { id: id(USER_PART.DELETE), line: admsUserDelete(row.pin) }
      );
    }
    for (const u of unsupported) {
      await db
        .update(device_users)
        .set({ state: "UNSUPPORTED", last_error: u.reason, lease_until: null, updated_at: sql`now()` })
        .where(eq(device_users.id, u.id));
    }
    commands.push(...(await this.claimPhotoCommands(db, deviceId)));
    return commands;
  }

  /**
   * App -> machine faces: a person already on the machine (DONE) whose JPEG photo is newer than
   * the last one sent gets it as a face photo (`BIOPHOTO`, type 9; the machine builds the face
   * from it). Sent once: `photo_sent_at` is stamped when claimed, so a silent or refusing machine
   * is not flooded; a refusal is shown in `last_error`, and a new photo is sent again. PNG photos
   * are not sent (ZKTeco takes JPEG only).
   */
  private async claimPhotoCommands(db: DbOrTx, deviceId: string): Promise<UserCommand[]> {
    const claimed = await db.execute<{ pin: string; command_seq: string; data: Buffer }>(sql`
      WITH due AS (
        SELECT u.id FROM device_users u
        JOIN member_photos p ON p.member_id = u.member_id AND p.content_type = 'image/jpeg'
        WHERE u.device_id = ${deviceId}::uuid AND u.wanted = 'PRESENT' AND u.state = 'DONE'
          AND (u.photo_sent_at IS NULL OR p.updated_at > u.photo_sent_at)
        ORDER BY u.updated_at
        LIMIT ${PHOTOS_PER_POLL}
        FOR UPDATE OF u SKIP LOCKED
      )
      UPDATE device_users u SET photo_sent_at = now()
      FROM due, member_photos p
      WHERE u.id = due.id AND p.member_id = u.member_id
      RETURNING u.pin, u.command_seq::text, p.data
    `);
    return claimed.rows.map((r) => ({
      id: Number(r.command_seq) * 10 + USER_PART.PHOTO,
      line: admsFacePhoto(r.pin, Buffer.from(r.data).toString("base64")),
    }));
  }

  /** A face photo came from this machine: it already has it, so do not send it back. */
  async markPhotoOnMachine(db: DbOrTx, deviceId: string, memberId: string): Promise<void> {
    await db
      .update(device_users)
      .set({ photo_sent_at: sql`now()` })
      .where(and(eq(device_users.device_id, deviceId), eq(device_users.member_id, memberId)));
  }

  /**
   * Applies the machine's answers. Only the final part counts (the delete of an old PIN may
   * fail harmlessly when it was never there). Only the current `command_seq` is updated, so an
   * answer about an older change does nothing.
   */
  async recordAdmsResults(db: DbOrTx, deviceId: string, reports: { id: number; returnCode: number }[]): Promise<void> {
    for (const r of reports) {
      const part = r.id % 10;
      const seq = Math.floor(r.id / 10);
      if (part === USER_PART.PHOTO) {
        // The person stays DONE; only the face is missing. A new photo in the app is sent again.
        if (r.returnCode < 0) {
          await db
            .update(device_users)
            .set({ last_error: `The machine refused the face photo (code ${r.returnCode}). Try a clear, front-facing JPEG.`, updated_at: sql`now()` })
            .where(and(eq(device_users.device_id, deviceId), eq(device_users.command_seq, seq)));
        }
        continue;
      }
      if (part !== USER_PART.UPSERT && part !== USER_PART.DELETE) continue;
      const current = and(
        eq(device_users.device_id, deviceId),
        eq(device_users.command_seq, seq),
        eq(device_users.state, "SENT")
      );
      if (r.returnCode < 0) {
        await db
          .update(device_users)
          .set({
            state: "FAILED",
            last_error: `The machine refused it (code ${r.returnCode}).`,
            lease_until: null,
            not_before: sql`now() + least(power(2, ${device_users.attempts}), 60) * interval '1 minute'`,
            updated_at: sql`now()`,
          })
          .where(current);
      } else if (part === USER_PART.DELETE) {
        // A person held back by door access keeps their row (state DONE): it remembers that they are off the machine.
        await db.update(device_users).set({ state: "DONE", last_error: null, done_at: sql`now()`, updated_at: sql`now()` }).where(and(current, eq(device_users.wanted, "ABSENT"), eq(device_users.access_blocked, true)));
        await db.delete(device_users).where(and(current, eq(device_users.wanted, "ABSENT"), eq(device_users.access_blocked, false)));
      } else {
        await db
          .update(device_users)
          .set({ state: "DONE", done_at: sql`now()`, previous_pin: null, lease_until: null, last_error: null, updated_at: sql`now()` })
          .where(current);
      }
    }
  }
}
