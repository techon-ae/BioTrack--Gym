import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import {
  audit_logs,
  branches,
  departments,
  device_users,
  devices,
  employees,
  punches,
  and,
  asc,
  desc,
  eq,
  ne,
  sql,
} from "@biometric/db";
import {
  pinDeviceProblem,
  pinProblem,
  suggestPin,
  type PinCheck,
  type PinsPage,
  type ResolvedScope,
  type UnknownPin,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { branchWhere, employeeWhere } from "../../common/scope/scope-filter";
import { pgCode } from "../../common/pg-error";
import { DeviceUsersService } from "../device-users/device-users.service";
import { linkOrphanPunches } from "./pin-punches";
import type { ListPinsQueryDto } from "./dto";

const fullName = sql<string>`concat_ws(' ', ${employees.first_name}, ${employees.last_name})`;
const UNKNOWN_LIMIT = 200;

export interface PinActor {
  organizationId: string;
  userId: string;
  scope: ResolvedScope;
}

/** Device PINs: the list, a free-PIN suggestion, live checks, safe changes and unknown PINs. */
@Injectable()
export class PinsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly deviceUsers: DeviceUsersService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** Per person: how many machines should hold them and how many confirmed, are waiting or failed. */
  private machineCounts() {
    return this.db
      .select({
        employeeId: device_users.employee_id,
        total: sql<number>`count(*)::int`.as("total"),
        done: sql<number>`(count(*) FILTER (WHERE ${device_users.state} = 'DONE'))::int`.as("done"),
        waiting: sql<number>`(count(*) FILTER (WHERE ${device_users.state} IN ('PENDING', 'SENT')))::int`.as("waiting"),
        failed: sql<number>`(count(*) FILTER (WHERE ${device_users.state} = 'FAILED'))::int`.as("failed"),
        unsupported: sql<number>`(count(*) FILTER (WHERE ${device_users.state} = 'UNSUPPORTED'))::int`.as("unsupported"),
        problem: sql<string | null>`min(${device_users.last_error}) FILTER (WHERE ${device_users.state} IN ('FAILED', 'UNSUPPORTED'))`.as(
          "problem"
        ),
      })
      .from(device_users)
      .where(eq(device_users.wanted, "PRESENT"))
      .groupBy(device_users.employee_id)
      .as("m");
  }

  async list(organizationId: string, scope: ResolvedScope, q: ListPinsQueryDto): Promise<PinsPage> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const like = q.search?.trim() ? `%${q.search.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    const base = and(
      eq(employees.organization_id, organizationId),
      ne(employees.status, "TERMINATED"),
      employeeWhere(scope),
      q.branchId ? eq(employees.branch_id, q.branchId) : undefined
    );
    const where = and(
      base,
      like ? sql`(${fullName} ILIKE ${like} OR ${employees.employee_code} ILIKE ${like} OR ${employees.device_pin} ILIKE ${like})` : undefined
    );
    const m = this.machineCounts();

    const [rows, [counts], unknownPins] = await Promise.all([
      this.db
        .select({
          employeeId: employees.id,
          employeeName: fullName,
          employeeCode: employees.employee_code,
          status: employees.status,
          branchId: employees.branch_id,
          branchName: branches.name,
          departmentName: departments.name,
          pin: employees.device_pin,
          total: m.total,
          done: m.done,
          waiting: m.waiting,
          failed: m.failed,
          unsupported: m.unsupported,
          problem: m.problem,
        })
        .from(employees)
        .leftJoin(branches, eq(employees.branch_id, branches.id))
        .leftJoin(departments, eq(employees.department_id, departments.id))
        .leftJoin(m, eq(m.employeeId, employees.id))
        .where(where)
        .orderBy(asc(employees.first_name), asc(employees.employee_code))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db
        .select({
          total: sql<number>`(count(*) FILTER (WHERE ${where ?? sql`true`}))::int`,
          withPin: sql<number>`count(*)::int`,
          waiting: sql<number>`(count(*) FILTER (WHERE ${m.waiting} > 0))::int`,
          failed: sql<number>`(count(*) FILTER (WHERE ${m.failed} + ${m.unsupported} > 0))::int`,
        })
        .from(employees)
        .leftJoin(m, eq(m.employeeId, employees.id))
        .where(base),
      this.unknownCount(organizationId, scope),
    ]);

    return {
      items: rows.map((r) => ({
        employeeId: r.employeeId,
        employeeName: r.employeeName,
        employeeCode: r.employeeCode,
        status: r.status,
        branchId: r.branchId,
        branchName: r.branchName,
        departmentName: r.departmentName,
        pin: r.pin,
        machines: {
          total: r.total ?? 0,
          done: r.done ?? 0,
          waiting: r.waiting ?? 0,
          failed: r.failed ?? 0,
          unsupported: r.unsupported ?? 0,
          problem: r.problem ?? null,
        },
      })),
      total: counts?.total ?? 0,
      page,
      pageSize,
      summary: {
        withPin: counts?.withPin ?? 0,
        waiting: counts?.waiting ?? 0,
        failed: counts?.failed ?? 0,
        unknownPins,
      },
    };
  }

  /** One above the highest numeric PIN the company ever used (leavers included, so a machine
   *  that still holds a leaver's finger is never handed to someone new by accident). */
  async suggest(organizationId: string): Promise<{ pin: string }> {
    const rows = await this.db
      .select({ pin: employees.device_pin })
      .from(employees)
      .where(eq(employees.organization_id, organizationId));
    return { pin: suggestPin(rows.map((r) => r.pin)) };
  }

  /** Live form check: format, who holds it now, and machines in the branch that cannot take it. */
  async check(
    organizationId: string,
    scope: ResolvedScope,
    raw: string,
    employeeId?: string,
    branchId?: string
  ): Promise<PinCheck> {
    const pin = raw.trim();
    const problem = pinProblem(pin);
    if (problem) return { problem, takenBy: null, warnings: [] };

    const [holder] = await this.db
      .select({ id: employees.id })
      .from(employees)
      .where(
        and(
          eq(employees.organization_id, organizationId),
          eq(employees.device_pin, pin),
          ne(employees.status, "TERMINATED"),
          employeeId ? ne(employees.id, employeeId) : undefined
        )
      );
    let takenBy: PinCheck["takenBy"] = null;
    if (holder) {
      const [visible] = await this.db
        .select({ name: fullName })
        .from(employees)
        .where(and(eq(employees.id, holder.id), employeeWhere(scope)));
      takenBy = { id: holder.id, name: visible?.name ?? null };
    }

    let branch = branchId ?? null;
    if (employeeId) {
      const [emp] = await this.db
        .select({ branchId: employees.branch_id })
        .from(employees)
        .where(and(eq(employees.organization_id, organizationId), eq(employees.id, employeeId)));
      branch = emp?.branchId ?? branch;
    }
    const machines = branch
      ? await this.db
          .select({ name: devices.name, protocol: devices.protocol })
          .from(devices)
          .where(
            and(
              eq(devices.organization_id, organizationId),
              eq(devices.branch_id, branch),
              eq(devices.is_active, true),
              eq(devices.sync_users, true)
            )
          )
      : [];
    const warnings = machines.flatMap((d) => {
      const why = pinDeviceProblem(pin, d.protocol);
      return why ? [`${d.name}: ${why}`] : [];
    });
    return { problem: null, takenBy, warnings };
  }

  /**
   * Give an employee a new PIN. In one transaction: the PIN changes, punches that arrived
   * with it while nobody owned it become theirs (and those days recalculate), the machines
   * get the old PIN removed and the new one added, and the change is logged.
   */
  async change(actor: PinActor, employeeId: string, raw: string) {
    const pin = raw.trim();
    const problem = pinProblem(pin);
    if (problem) throw new BadRequestException(problem);

    return this.db
      .transaction(async (tx) => {
        const [emp] = await tx
          .select({ id: employees.id, pin: employees.device_pin, status: employees.status, name: fullName })
          .from(employees)
          .where(and(eq(employees.organization_id, actor.organizationId), eq(employees.id, employeeId), employeeWhere(actor.scope)))
          .for("update");
        if (!emp) throw new NotFoundException("Employee not found.");
        if (emp.status === "TERMINATED") {
          throw new BadRequestException("This person has left. Reactivate them before giving them a PIN.");
        }
        if (emp.pin === pin) return { employeeId, pin, linkedPunches: 0, message: "The PIN is unchanged." };

        const [holder] = await tx
          .select({ id: employees.id })
          .from(employees)
          .where(
            and(
              eq(employees.organization_id, actor.organizationId),
              eq(employees.device_pin, pin),
              ne(employees.status, "TERMINATED"),
              ne(employees.id, employeeId)
            )
          );
        if (holder) throw new ConflictException(`PIN ${pin} already belongs to someone else.`);

        await tx.update(employees).set({ device_pin: pin, updated_at: new Date() }).where(eq(employees.id, employeeId));
        const linkedPunches = await linkOrphanPunches(tx, actor.organizationId, employeeId);
        await this.deviceUsers.planEmployees(tx, actor.organizationId, [employeeId]);
        await tx.insert(audit_logs).values({
          organization_id: actor.organizationId,
          user_id: actor.userId,
          action: "PIN_CHANGED",
          entity: "employees",
          entity_id: employeeId,
          details: { from: emp.pin, to: pin, linkedPunches },
        });
        return {
          employeeId,
          pin,
          linkedPunches,
          message:
            `${emp.name} now has PIN ${pin}.` +
            (linkedPunches > 0 ? ` ${linkedPunches} earlier punch${linkedPunches === 1 ? "" : "es"} with this PIN now count for them.` : ""),
        };
      })
      .catch((err: unknown) => {
        if (pgCode(err) === "23505") throw new ConflictException(`PIN ${pin} already belongs to someone else.`);
        throw err;
      });
  }

  /** Unknown PINs are machine-level: only accounts that see whole branches (or everyone) see them. */
  private unknownWhere(organizationId: string, scope: ResolvedScope) {
    const by = scope.employees.by;
    if (by !== "ALL" && by !== "BRANCH") return sql`false`;
    return and(
      eq(punches.organization_id, organizationId),
      sql`${punches.employee_id} IS NULL`,
      sql`${punches.device_id} IS NOT NULL`,
      branchWhere(scope, devices.branch_id),
      sql`${punches.device_pin} <> '0'`,
      sql`NOT EXISTS (SELECT 1 FROM employees e WHERE e.organization_id = ${punches.organization_id}
            AND e.device_pin = ${punches.device_pin} AND e.status <> 'TERMINATED')`
    );
  }

  private async unknownCount(organizationId: string, scope: ResolvedScope): Promise<number> {
    const [row] = await this.db
      .select({ n: sql<number>`count(DISTINCT ${punches.device_pin})::int` })
      .from(punches)
      .innerJoin(devices, eq(punches.device_id, devices.id))
      .where(this.unknownWhere(organizationId, scope));
    return row?.n ?? 0;
  }

  /** PINs the machines sent that nobody (still employed) owns, newest first. */
  async unknown(organizationId: string, scope: ResolvedScope): Promise<UnknownPin[]> {
    const rows = await this.db
      .select({
        pin: sql<string>`${punches.device_pin}`,
        deviceId: punches.device_id,
        deviceName: devices.name,
        branchName: branches.name,
        punches: sql<number>`count(*)::int`,
        firstSeen: sql<Date>`min(${punches.punched_at})`,
        lastSeen: sql<Date>`max(${punches.punched_at})`,
      })
      .from(punches)
      .innerJoin(devices, eq(punches.device_id, devices.id))
      .leftJoin(branches, eq(devices.branch_id, branches.id))
      .where(this.unknownWhere(organizationId, scope))
      .groupBy(punches.device_pin, punches.device_id, devices.name, branches.name)
      .orderBy(desc(sql`max(${punches.punched_at})`))
      .limit(UNKNOWN_LIMIT);
    return rows.map((r) => ({
      ...r,
      firstSeen: new Date(r.firstSeen).toISOString(),
      lastSeen: new Date(r.lastSeen).toISOString(),
    }));
  }
}
