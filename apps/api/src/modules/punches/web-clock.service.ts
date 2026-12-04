import { ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from "@nestjs/common";
import {
  audit_logs,
  branches,
  employee_group_members,
  employees,
  organizations,
  punches,
  rule_set_departments,
  rule_set_employees,
  rule_sets,
  and,
  desc,
  eq,
  enqueueRecalcDays,
  punch_face_checks,
  punchRecalcDates,
  sql,
} from "@biometric/db";
import {
  APP_PUNCH_SAVED,
  WEB_PUNCH_GAP_SECONDS,
  allowedCircles,
  decideWebPunch,
  nextPunchState,
  localDateOf,
  resolveRuleSet,
  type AppPunchState,
  type BranchArea,
  type AllowedCircle,
  type FaceClockInfo,
  type WebPunchMode,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { FaceService, type FacePictures } from "../face/face.service";

export interface ClockStatus {
  mode: WebPunchMode;
  ruleSetName: string | null;
  branchName: string;
  /** Branch time zone: the card shows times in it, like the rest of the page. */
  timeZone: string;
  /** BRANCH_AREA only: the branch has a point to measure from. */
  areaReady: boolean;
  radiusM: number;
  /** The branch's punching point, so the app can show where the person stands. Null when not set. */
  office: { lat: number; lng: number } | null;
  /** The last web or machine punch today (branch time), newest first. */
  lastPunch: { at: string; state: string; source: string } | null;
  /** Every allowed place: the branch (name null) and its extra places. */
  places: AllowedCircle[];
  /** The company asks for a note with every punch. */
  remarkRequired: boolean;
  /** The punch most likely to come next, after today's last one. */
  next: AppPunchState;
  /** Whether a face check goes with the punch, and what this person still needs for it. */
  face: FaceClockInfo;
}

/**
 * Web clock-in: an employee punches from the app. Who may do it comes from their rule set
 * (`web_punch`); where from comes from their branch area. The time is always the server's.
 */
@Injectable()
export class WebClockService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly face: FaceService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** The person, their branch area and the web punch mode of the rule set that applies to them. */
  private async context(organizationId: string, employeeId: string) {
    const [emp] = await this.db
      .select({
        id: employees.id,
        status: employees.status,
        mobileApp: organizations.mobile_app_enabled,
        remarkRequired: organizations.web_punch_remark_required,
        places: branches.punch_places,
        departmentId: employees.department_id,
        branchName: branches.name,
        timeZone: branches.timezone,
        lat: branches.latitude,
        lng: branches.longitude,
        radiusM: branches.geofence_radius_m,
        allowedIps: branches.allowed_ips,
      })
      .from(employees)
      .innerJoin(branches, eq(branches.id, employees.branch_id))
      .innerJoin(organizations, eq(organizations.id, employees.organization_id))
      .where(and(eq(employees.id, employeeId), eq(employees.organization_id, organizationId)))
      .limit(1);
    if (!emp) throw new NotFoundException("Your employee record was not found.");

    const [sets, deptLinks, personLinks, groups] = await Promise.all([
      this.db
        .select({
          id: rule_sets.id,
          name: rule_sets.name,
          scope: rule_sets.scope,
          isActive: rule_sets.is_active,
          employeeGroupId: rule_sets.employee_group_id,
          createdAt: rule_sets.created_at,
          webPunch: rule_sets.web_punch,
        })
        .from(rule_sets)
        .where(eq(rule_sets.organization_id, organizationId)),
      this.db
        .select({ ruleSetId: rule_set_departments.rule_set_id })
        .from(rule_set_departments)
        .where(
          and(eq(rule_set_departments.organization_id, organizationId), eq(rule_set_departments.department_id, emp.departmentId))
        ),
      this.db
        .select({ ruleSetId: rule_set_employees.rule_set_id })
        .from(rule_set_employees)
        .where(and(eq(rule_set_employees.organization_id, organizationId), eq(rule_set_employees.employee_id, employeeId))),
      this.db
        .select({ groupId: employee_group_members.employee_group_id })
        .from(employee_group_members)
        .where(
          and(eq(employee_group_members.organization_id, organizationId), eq(employee_group_members.employee_id, employeeId))
        ),
    ]);
    const deptSets = new Set(deptLinks.map((l) => l.ruleSetId));
    const personSets = new Set(personLinks.map((l) => l.ruleSetId));
    const ruleSet = resolveRuleSet(
      sets.map((s) => ({
        ...s,
        createdAt: s.createdAt.toISOString(),
        departmentIds: deptSets.has(s.id) ? [emp.departmentId] : [],
        employeeIds: personSets.has(s.id) ? [employeeId] : [],
      })),
      { employeeId, departmentId: emp.departmentId, groupIds: groups.map((g) => g.groupId) }
    );
    const area: BranchArea = { lat: emp.lat, lng: emp.lng, radiusM: emp.radiusM, allowedIps: emp.allowedIps, places: emp.places };
    // Nobody punches from the app unless the company has it; nor does a person who has left or is inactive.
    const mode: WebPunchMode = emp.mobileApp && emp.status === "ACTIVE" ? (ruleSet?.webPunch ?? "OFF") : "OFF";
    return { emp, area, mode, ruleSetName: ruleSet?.name ?? null };
  }

  private async lastPunchToday(organizationId: string, employeeId: string, timeZone: string) {
    const [last] = await this.db
      .select({ at: punches.punched_at, state: punches.punch_state, source: punches.source })
      .from(punches)
      .where(
        and(
          eq(punches.organization_id, organizationId),
          eq(punches.employee_id, employeeId),
          sql`${punches.punched_at} > now() - interval '36 hours'`
        )
      )
      .orderBy(desc(punches.punched_at), desc(punches.id))
      .limit(1);
    if (!last || localDateOf(last.at, timeZone) !== localDateOf(new Date(), timeZone)) return null;
    return last;
  }

  async status(organizationId: string, employeeId: string): Promise<ClockStatus> {
    const { emp, area, mode, ruleSetName } = await this.context(organizationId, employeeId);
    const last = await this.lastPunchToday(organizationId, employeeId, emp.timeZone);
    return {
      mode,
      ruleSetName,
      branchName: emp.branchName,
      timeZone: emp.timeZone,
      areaReady: allowedCircles(area).length > 0,
      places: allowedCircles(area),
      remarkRequired: emp.remarkRequired,
      radiusM: area.radiusM,
      office: area.lat !== null && area.lng !== null ? { lat: area.lat, lng: area.lng } : null,
      lastPunch: last ? { at: last.at.toISOString(), state: last.state, source: last.source } : null,
      next: nextPunchState(last?.state ?? null),
      face: await this.face.clockInfo(organizationId, employeeId),
    };
  }

  async clock(
    organizationId: string,
    userId: string,
    employeeId: string,
    input: { state: AppPunchState; lat?: number; lng?: number; accuracyM?: number; address?: string; remark?: string },
    client: { ip: string | null; userAgent: string | null },
    pictures: FacePictures = {}
  ) {
    const { emp, area, mode } = await this.context(organizationId, employeeId);
    const position =
      input.lat !== undefined && input.lng !== undefined && input.accuracyM !== undefined
        ? { lat: input.lat, lng: input.lng, accuracyM: input.accuracyM }
        : null;
    const decision = decideWebPunch(mode, area, position, client.ip);
    if (!decision.ok) throw new ForbiddenException({ message: decision.message, reason: decision.reason, distanceM: decision.distanceM });

    if (emp.remarkRequired && !input.remark?.trim()) {
      throw new ForbiddenException({ message: "Write a remark, then punch again.", reason: "NO_REMARK" });
    }

    // Last, as it is the costly check. Outside the transaction: it waits for the face service.
    const faceCheckId = await this.face.verify(organizationId, employeeId, pictures);

    const now = new Date();
    return this.db.transaction(async (tx) => {
      // One web punch a minute: a double tap or a retry does not make two punches.
      // Serialised per person so two parallel taps cannot both pass the check.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"web-punch:" + employeeId}))`);
      const [recent] = await tx
        .select({ id: punches.id })
        .from(punches)
        .where(
          and(
            eq(punches.organization_id, organizationId),
            eq(punches.employee_id, employeeId),
            eq(punches.source, "WEB"),
            sql`${punches.punched_at} > ${new Date(now.getTime() - WEB_PUNCH_GAP_SECONDS * 1000)}`
          )
        )
        .limit(1);
      if (recent) {
        throw new HttpException("You punched less than a minute ago. Wait a moment before punching again.", HttpStatus.TOO_MANY_REQUESTS);
      }

      // The address is the phone's own wording of the place: shown to people, never used to decide.
      const location = position
        ? {
            lat: position.lat,
            lng: position.lng,
            accuracyM: Math.round(position.accuracyM),
            distanceM: decision.distanceM,
            address: input.address?.trim() || null,
            // The place it was measured against, as it was then: places can be changed later.
            area: decision.place,
          }
        : null;
      const [punch] = await tx
        .insert(punches)
        .values({
          organization_id: organizationId,
          employee_id: employeeId,
          punched_at: now,
          punch_state: input.state,
          source: "WEB",
          raw_payload: { mode, location, remark: input.remark?.trim() || null, ip: client.ip, userAgent: client.userAgent?.slice(0, 300) ?? null },
        })
        .returning({ id: punches.id });
      if (faceCheckId) {
        await tx
          .update(punch_face_checks)
          .set({ punch_id: punch.id })
          .where(and(eq(punch_face_checks.id, faceCheckId), eq(punch_face_checks.organization_id, organizationId)));
      }

      const localDate = localDateOf(now, emp.timeZone);
      await enqueueRecalcDays(
        tx,
        punchRecalcDates(localDate).map((work_date) => ({ organization_id: organizationId, employee_id: employeeId, work_date }))
      );
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: userId,
        action: "WEB_PUNCH",
        entity: "punches",
        entity_id: String(punch.id),
        details: { state: input.state, mode, distanceM: decision.distanceM, faceChecked: faceCheckId !== null },
      });
      return {
        message: APP_PUNCH_SAVED[input.state],
        punchedAt: now.toISOString(),
        state: input.state,
        distanceM: decision.distanceM,
      };
    });
  }
}
