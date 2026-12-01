import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  audit_logs,
  employee_face_consents,
  employee_photos,
  employees,
  organizations,
  punch_face_checks,
  and,
  eq,
  sql,
} from "@biometric/db";
import {
  DEFAULT_FACE_SELFIE_DAYS,
  DEFAULT_FACE_THRESHOLDS,
  FACE_FAILURE_WINDOW_MINUTES,
  FACE_MAX_FAILURES,
  decideFace,
  type FaceClockInfo,
  type FaceSettings,
  type FaceThresholds,
  type ResolvedScope,
} from "@biometric/shared";
import { imageType, type UploadedImage } from "../../common/utils/image-type";
import { employeeWhere } from "../../common/scope/scope-filter";
import { DatabaseService } from "../../database/database.service";
import { FaceEngineClient } from "./face-engine.client";

export interface FacePictures {
  selfie?: UploadedImage;
}

/**
 * The face check of app punches: who must do it, who agreed, and the check itself. The pictures are
 * judged by `decideFace` (@biometric/shared) from the face service's measurements.
 */
@Injectable()
export class FaceService {
  private readonly thresholds: FaceThresholds;
  readonly selfieDays: number;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly engine: FaceEngineClient,
    config: ConfigService
  ) {
    const number = (name: string, fallback: number) => {
      const value = Number(config.get<string>(name));
      return Number.isFinite(value) && value > 0 ? value : fallback;
    };
    this.thresholds = {
      ...DEFAULT_FACE_THRESHOLDS,
      match: number("FACE_MATCH_THRESHOLD", DEFAULT_FACE_THRESHOLDS.match),
      live: number("FACE_LIVE_THRESHOLD", DEFAULT_FACE_THRESHOLDS.live),
    };
    this.selfieDays = Math.round(number("FACE_SELFIE_DAYS", DEFAULT_FACE_SELFIE_DAYS));
  }

  private get db() {
    return this.databaseService.db;
  }

  private async company(organizationId: string) {
    const [org] = await this.db
      .select({ face: organizations.web_punch_face, app: organizations.mobile_app_enabled })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .limit(1);
    return { face: org?.face ?? false, app: org?.app ?? false };
  }

  /** The company admin switched the face check on, in a company that has the phone app. */
  private async required(organizationId: string): Promise<boolean> {
    const { face, app } = await this.company(organizationId);
    return face && app;
  }

  async settings(organizationId: string): Promise<FaceSettings> {
    return { enabled: await this.required(organizationId), available: this.engine.available, selfieDays: this.selfieDays };
  }

  async saveSettings(organizationId: string, userId: string, enabled: boolean): Promise<FaceSettings> {
    if (!(await this.company(organizationId)).app) throw new ForbiddenException("Your company does not have the phone app.");
    if (enabled && !this.engine.available) {
      throw new BadRequestException("The face service is not set up on this server (FACE_URL).");
    }
    await this.db.transaction(async (tx) => {
      await tx.update(organizations).set({ web_punch_face: enabled, updated_at: new Date() }).where(eq(organizations.id, organizationId));
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: userId,
        action: "FACE_CHECK_SETTING_CHANGED",
        entity: "organizations",
        entity_id: organizationId,
        details: { enabled },
      });
    });
    return this.settings(organizationId);
  }

  private async hasConsent(organizationId: string, employeeId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: employee_face_consents.employee_id })
      .from(employee_face_consents)
      .where(and(eq(employee_face_consents.organization_id, organizationId), eq(employee_face_consents.employee_id, employeeId)))
      .limit(1);
    return Boolean(row);
  }

  async clockInfo(organizationId: string, employeeId: string): Promise<FaceClockInfo> {
    const [required, consented, [photo]] = await Promise.all([
      this.required(organizationId),
      this.hasConsent(organizationId, employeeId),
      this.db
        .select({ id: employee_photos.employee_id })
        .from(employee_photos)
        .where(and(eq(employee_photos.organization_id, organizationId), eq(employee_photos.employee_id, employeeId)))
        .limit(1),
    ]);
    return { required, available: this.engine.available, consented, hasPhoto: Boolean(photo), selfieDays: this.selfieDays };
  }

  /** The person's own agreement. Withdrawing also deletes their saved punch pictures. */
  async setConsent(organizationId: string, userId: string, employeeId: string, agree: boolean): Promise<FaceClockInfo> {
    await this.db.transaction(async (tx) => {
      if (agree) {
        await tx.insert(employee_face_consents).values({ organization_id: organizationId, employee_id: employeeId }).onConflictDoNothing();
      } else {
        await tx
          .delete(employee_face_consents)
          .where(and(eq(employee_face_consents.organization_id, organizationId), eq(employee_face_consents.employee_id, employeeId)));
        await tx
          .update(punch_face_checks)
          .set({ selfie: null })
          .where(and(eq(punch_face_checks.organization_id, organizationId), eq(punch_face_checks.employee_id, employeeId)));
      }
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: userId,
        action: agree ? "FACE_CONSENT_GIVEN" : "FACE_CONSENT_WITHDRAWN",
        entity: "employees",
        entity_id: employeeId,
      });
    });
    return this.clockInfo(organizationId, employeeId);
  }

  /**
   * Checks the picture sent with a punch. Returns the saved check's id (to link to the punch), or
   * null when the company does not ask for a face check. Throws when the punch must not be saved.
   */
  async verify(organizationId: string, employeeId: string, pictures: FacePictures): Promise<string | null> {
    if (!(await this.required(organizationId))) return null;

    const { selfie } = pictures;
    if (!selfie) {
      throw new BadRequestException("Your company checks your face at each punch. Update the app and try again.");
    }
    if (imageType(selfie.buffer) !== "image/jpeg") {
      throw new BadRequestException("The picture must be a JPEG image.");
    }
    if (!(await this.hasConsent(organizationId, employeeId))) {
      throw new ForbiddenException({ message: "Agree to the face check before punching.", reason: "NO_CONSENT" });
    }
    const [photo] = await this.db
      .select({ data: employee_photos.data })
      .from(employee_photos)
      .where(and(eq(employee_photos.organization_id, organizationId), eq(employee_photos.employee_id, employeeId)))
      .limit(1);
    if (!photo) {
      throw new ForbiddenException({ message: "You have no photo on file. Ask HR to upload one, then punch again.", reason: "NO_PHOTO" });
    }

    const [{ failures }] = await this.db
      .select({ failures: sql<number>`count(*)::int` })
      .from(punch_face_checks)
      .where(
        and(
          eq(punch_face_checks.organization_id, organizationId),
          eq(punch_face_checks.employee_id, employeeId),
          eq(punch_face_checks.passed, false),
          sql`${punch_face_checks.created_at} > now() - make_interval(mins => ${FACE_FAILURE_WINDOW_MINUTES})`
        )
      );
    if (failures >= FACE_MAX_FAILURES) {
      throw new HttpException(
        `The face check failed ${FACE_MAX_FAILURES} times. Wait ${FACE_FAILURE_WINDOW_MINUTES} minutes, or ask HR to add the punch.`,
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    const measured = await this.engine.measure({ reference: photo.data, selfie: selfie.buffer });
    const decision = decideFace(measured, this.thresholds);
    const [check] = await this.db
      .insert(punch_face_checks)
      .values({
        organization_id: organizationId,
        employee_id: employeeId,
        passed: decision.ok,
        reason: decision.ok ? null : decision.reason,
        match_score: measured.selfie.match,
        live_score: measured.selfie.live,
        selfie: selfie.buffer,
      })
      .returning({ id: punch_face_checks.id });
    if (!decision.ok) throw new ForbiddenException({ message: decision.message, reason: decision.reason });
    return check.id;
  }

  /** The picture behind a punch, for someone who may see that person's punches. Each look is logged. */
  async punchPicture(organizationId: string, userId: string, scope: ResolvedScope, punchId: number): Promise<Buffer> {
    const [row] = await this.db
      .select({ id: punch_face_checks.id, selfie: punch_face_checks.selfie })
      .from(punch_face_checks)
      .innerJoin(employees, eq(employees.id, punch_face_checks.employee_id))
      .where(and(eq(punch_face_checks.organization_id, organizationId), eq(punch_face_checks.punch_id, punchId), employeeWhere(scope)))
      .limit(1);
    if (!row?.selfie) throw new NotFoundException("There is no saved picture for this punch.");
    await this.db.insert(audit_logs).values({
      organization_id: organizationId,
      user_id: userId,
      action: "FACE_PICTURE_VIEWED",
      entity: "punches",
      entity_id: String(punchId),
    });
    return row.selfie;
  }
}
