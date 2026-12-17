import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import {
  organizations,
  branches,
  departments,
  designations,
  designation_departments,
  designation_branches,
  members,
  member_photos,
  audit_logs,
  users,
  eq,
  and,
  sql,
} from "@biometric/db";
import { pinProblem, type ResolvedScope } from "@biometric/shared";
import { profileForCreate, profileForUpdate } from "./member-profile";
import { DatabaseService } from "../../database/database.service";
import { DeviceUsersService } from "../device-users/device-users.service";
import { assertAnotherCompanyAdmin } from "../../common/utils/company-admins";
import { linkOrphanPunches } from "./pin-punches";
import { assertContactRules, nextCardNo, nextMemberCode } from "./member-rules";
import { loadGymRules } from "../gym-settings/gym-rules";
import { memberWhere } from "../../common/scope/scope-filter";
import { nameOrCode } from "../reports/report-sql";
import { reportToXlsx } from "../reports/report-xlsx";
import type { ReportColumn, ReportRow } from "@biometric/shared";
import { defaultDepartmentId } from "../../common/utils/default-department";
import {
  CreateMemberDto,
  UpdateMemberDto,
} from "./dto";

export interface MemberFilters {
  branchId?: string;
  departmentId?: string;
  status?: string;
  search?: string;
  /** Part of the full name or the code, or the whole User ID: unlike `search`, never matches email or phone. */
  identity?: string;
  /** The signed-in person's data access; only people within it are returned. */
  scope?: ResolvedScope;
}

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;
const EXPORT_LIMIT = 10_000;
const OPTIONS_LIMIT = 1000;

@Injectable()
export class MembersService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly deviceUsers: DeviceUsersService
  ) {}

  // =========================================================================
  // 1. CREATE MEMBER (Area C: Company Lock, Quota, Branch-Dept-Desig Match)
  // =========================================================================
  /** The branch's "Unassigned" department, for a member nobody placed in one. Made before any transaction. */
  async defaultDepartmentId(organizationId: string, branchId: string): Promise<string> {
    const db = this.databaseService.db;
    const [branch] = await db
      .select({ id: branches.id })
      .from(branches)
      .where(and(eq(branches.id, branchId), eq(branches.organization_id, organizationId)));
    if (!branch) throw new NotFoundException("Selected Branch not found in this organization");
    return defaultDepartmentId(db, organizationId, branchId);
  }

  async createMember(organizationId: string, input: CreateMemberDto) {
    // The department is looked up first: making one inside the transaction would wait on the company row lock.
    const departmentId = input.departmentId ?? (await this.defaultDepartmentId(organizationId, input.branchId));
    const dto = { ...input, departmentId };
    return this.databaseService.db.transaction(async (tx) => {
      // 1. Row Lock on Company under transaction to strictly enforce max_members plan limit
      const [org] = await tx
        .select({
          id: organizations.id,
          maxMembers: organizations.max_members,
        })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .for("update");

      if (!org) {
        throw new NotFoundException("Organization context not found");
      }

      // Check current ACTIVE member count against plan quota (only ACTIVE count)
      const targetStatus = dto.status || "ACTIVE";
      const maxMembersLimit = org.maxMembers ?? Infinity; // empty: no limit
      if (targetStatus === "ACTIVE") {
        const [activeCountRes] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(members)
          .where(
            and(
              eq(members.organization_id, organizationId),
              eq(members.status, "ACTIVE")
            )
          );

        if ((activeCountRes?.count ?? 0) >= maxMembersLimit) {
          throw new BadRequestException(
            `Company plan limit reached. Maximum active members allowed: ${maxMembersLimit}`
          );
        }
      }

      // 2. The member number: typed, or made by the gym's auto-number rule. Then unique per company.
      const rules = await loadGymRules(tx, organizationId);
      const memberCode = dto.memberCode?.trim() || (rules.autoMemberCode ? await nextMemberCode(tx, organizationId, rules.memberCodePrefix) : "");
      if (!memberCode) throw new BadRequestException("Member code is required");
      const [existingCode] = await tx
        .select({ id: members.id })
        .from(members)
        .where(
          and(
            eq(members.organization_id, organizationId),
            eq(members.member_code, memberCode)
          )
        );

      if (existingCode) {
        throw new ConflictException(
          `Member code "${memberCode}" already exists in this organization`
        );
      }

      // 3. Validate device_pin: format, then unique while not TERMINATED
      const pinError = pinProblem(dto.devicePin);
      if (pinError) throw new BadRequestException(pinError);
      const [existingPin] = await tx
        .select({ id: members.id, status: members.status })
        .from(members)
        .where(
          and(
            eq(members.organization_id, organizationId),
            eq(members.device_pin, dto.devicePin.trim()),
            sql`${members.status} != 'TERMINATED'`
          )
        );

      if (existingPin) {
        throw new ConflictException(
          `User ID "${dto.devicePin}" is already assigned to an active member. A User ID can only be reused once that member has left.`
        );
      }

      // 4. Validate Branch
      const [branch] = await tx
        .select({ id: branches.id, name: branches.name, isActive: branches.is_active })
        .from(branches)
        .where(
          and(
            eq(branches.id, dto.branchId),
            eq(branches.organization_id, organizationId)
          )
        );

      if (!branch) {
        throw new NotFoundException("Selected Branch not found in this organization");
      }

      // 5. Validate Department belongs to the chosen branch
      const [dept] = await tx
        .select({
          id: departments.id,
          branchId: departments.branch_id,
          name: departments.name,
        })
        .from(departments)
        .where(
          and(
            eq(departments.id, dto.departmentId),
            eq(departments.organization_id, organizationId)
          )
        );

      if (!dept) {
        throw new NotFoundException("Selected Department not found in this organization");
      }

      if (dept.branchId !== dto.branchId) {
        throw new BadRequestException(
          `Department "${dept.name}" does not belong to branch "${branch.name}". Company rules require the department to belong to the chosen branch.`
        );
      }

      // 6. Validate Designation if provided (must be allowed in that department and branch)
      if (dto.designationId) {
        const [desig] = await tx
          .select({ id: designations.id, name: designations.name })
          .from(designations)
          .where(
            and(
              eq(designations.id, dto.designationId),
              eq(designations.organization_id, organizationId)
            )
          );

        if (!desig) {
          throw new NotFoundException("Selected Designation not found in this organization");
        }

        // Must be linked to department
        const [deptLink] = await tx
          .select({ designationId: designation_departments.designation_id })
          .from(designation_departments)
          .where(
            and(
              eq(designation_departments.designation_id, dto.designationId),
              eq(designation_departments.department_id, dto.departmentId)
            )
          );

        if (!deptLink) {
          throw new BadRequestException(
            `Designation "${desig.name}" is not permitted in Department "${dept.name}". Please link it first under Organization Setup.`
          );
        }

        // Must be linked to branch
        const [branchLink] = await tx
          .select({ designationId: designation_branches.designation_id })
          .from(designation_branches)
          .where(
            and(
              eq(designation_branches.designation_id, dto.designationId),
              eq(designation_branches.branch_id, dto.branchId)
            )
          );

        if (!branchLink) {
          throw new BadRequestException(
            `Designation "${desig.name}" is not permitted in Branch "${branch.name}". Please link it first under Organization Setup.`
          );
        }
      }

      // 7. Profile: the gym's card-number and mobile / reference rules, then insert the member.
      const profile = profileForCreate(dto);
      if (!profile.card_no && rules.autoCardNo) profile.card_no = await nextCardNo(tx, organizationId);
      await assertContactRules(
        tx,
        organizationId,
        rules,
        { mobile: { value: profile.mobile, touched: true, changed: true }, referenceNo: { value: profile.reference_no, touched: true, changed: true } }
      );
      const [newMember] = await tx
        .insert(members)
        .values({
          organization_id: organizationId,
          member_code: memberCode,
          device_pin: dto.devicePin.trim(),
          first_name: dto.firstName.trim(),
          last_name: dto.lastName?.trim() || null,
          email: dto.email?.trim().toLowerCase() || null,
          phone: dto.phone?.trim() || null,
          ...profile,
          branch_id: dto.branchId,
          department_id: dto.departmentId,
          designation_id: dto.designationId || null,
          join_date: dto.joinDate || null,
          status: targetStatus as "ACTIVE" | "INACTIVE" | "TERMINATED",
        })
        .returning();

      // 8. Punches that arrived with this PIN before anyone owned it (inside the employment
      // dates, in the machine's local time) become this person's.
      await linkOrphanPunches(tx, organizationId, newMember.id);

      // 9. Put the person on the machines of their branch that receive members.
      await this.deviceUsers.planMembers(tx, organizationId, [newMember.id]);

      return newMember;
    });
  }

  // =========================================================================
  // 2. UPDATE / TRANSFER / TERMINATE / REACTIVATE MEMBER
  // =========================================================================
  async updateMember(
    organizationId: string,
    memberId: string,
    dto: UpdateMemberDto
  ) {
    return this.databaseService.db.transaction(async (tx) => {
      const [emp] = await tx
        .select()
        .from(members)
        .where(
          and(
            eq(members.id, memberId),
            eq(members.organization_id, organizationId)
          )
        )
        .for("update");

      if (!emp) {
        throw new NotFoundException("Member not found in this organization");
      }

      // Check Status Transition Rules
      const newStatus = dto.status || emp.status;

      // 1. Reactivation Rule: INACTIVE/TERMINATED to ACTIVE counts against max_members
      if (emp.status !== "ACTIVE" && newStatus === "ACTIVE") {
        const [org] = await tx
          .select({ maxMembers: organizations.max_members })
          .from(organizations)
          .where(eq(organizations.id, organizationId))
          .for("update");

        const [activeCountRes] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(members)
          .where(
            and(
              eq(members.organization_id, organizationId),
              eq(members.status, "ACTIVE")
            )
          );

        const maxMembersLimit = org.maxMembers ?? Infinity; // empty: no limit
        if ((activeCountRes?.count ?? 0) >= maxMembersLimit) {
          throw new BadRequestException(
            `Cannot activate member: company plan limit reached (${maxMembersLimit} active members allowed)`
          );
        }

        // If previously terminated, ensure device_pin is not held by another non-terminated member
        if (emp.status === "TERMINATED") {
          const [pinConflict] = await tx
            .select({ id: members.id })
            .from(members)
            .where(
              and(
                eq(members.organization_id, organizationId),
                eq(members.device_pin, emp.device_pin),
                sql`${members.id} != ${memberId}`,
                sql`${members.status} != 'TERMINATED'`
              )
            );

          if (pinConflict) {
            throw new ConflictException(
              `User ID "${emp.device_pin}" has been assigned to another active member, so this person cannot be reactivated with it.`
            );
          }
        }
      }

      // 2. Termination Rule: status TERMINATED needs an end date. End date not before join date.
      if (newStatus === "TERMINATED" && emp.status !== "TERMINATED") {
        // Their sign-in ends with the employment, so they cannot be the only Company Admin.
        await assertAnotherCompanyAdmin(tx, organizationId, { memberId });
      }
      if (newStatus === "TERMINATED") {
        const effectiveEndDate = dto.endDate !== undefined ? dto.endDate : emp.end_date;
        if (!effectiveEndDate) {
          throw new BadRequestException(
            "Status TERMINATED requires an end date (endDate)."
          );
        }

        if (emp.join_date && new Date(effectiveEndDate) < new Date(emp.join_date)) {
          throw new BadRequestException("End date cannot be before join date.");
        }

        // Check if member is currently a Department HOD
        const [hodDept] = await tx
          .select({ id: departments.id, name: departments.name })
          .from(departments)
          .where(
            and(
              eq(departments.organization_id, organizationId),
              eq(departments.hod_member_id, memberId)
            )
          );

        if (hodDept) {
          throw new BadRequestException(
            `Cannot terminate member: They are currently Head of Department (HOD) for "${hodDept.name}". Please reassign the HOD first.`
          );
        }
      }

      // 3. Transfer Rules: Branch or Department change
      const targetBranchId = dto.branchId || emp.branch_id;
      const targetDeptId = dto.departmentId || emp.department_id;
      const targetDesigId =
        dto.designationId !== undefined ? dto.designationId : emp.designation_id;

      const isTransferringDept = targetDeptId !== emp.department_id;
      const isTransferringBranch = targetBranchId !== emp.branch_id;

      if (isTransferringDept || isTransferringBranch) {
        // Transfer safety rule: A transfer is refused if the person is a HOD
        const [hodDept] = await tx
          .select({ id: departments.id, name: departments.name })
          .from(departments)
          .where(
            and(
              eq(departments.organization_id, organizationId),
              eq(departments.hod_member_id, memberId)
            )
          );

        if (hodDept && isTransferringDept) {
          throw new BadRequestException(
            `Transfer refused: Member is currently Head of Department (HOD) of "${hodDept.name}". Moving the HOD to another department is refused until the HOD is changed.`
          );
        }

        // Verify target department belongs to target branch
        const [dept] = await tx
          .select({
            id: departments.id,
            branchId: departments.branch_id,
            name: departments.name,
          })
          .from(departments)
          .where(
            and(
              eq(departments.id, targetDeptId),
              eq(departments.organization_id, organizationId)
            )
          );

        if (!dept || dept.branchId !== targetBranchId) {
          throw new BadRequestException(
            "Transfer refused: Target department does not belong to the selected target branch."
          );
        }

        // Transfer safety rule: A transfer is refused if the designation is not allowed in the new department/branch
        if (targetDesigId) {
          const [deptLink] = await tx
            .select({ designationId: designation_departments.designation_id })
            .from(designation_departments)
            .where(
              and(
                eq(designation_departments.designation_id, targetDesigId),
                eq(designation_departments.department_id, targetDeptId)
              )
            );

          if (!deptLink) {
            throw new BadRequestException(
              "Transfer refused: The member's designation is not allowed in the target department."
            );
          }

          const [branchLink] = await tx
            .select({ designationId: designation_branches.designation_id })
            .from(designation_branches)
            .where(
              and(
                eq(designation_branches.designation_id, targetDesigId),
                eq(designation_branches.branch_id, targetBranchId)
              )
            );

          if (!branchLink) {
            throw new BadRequestException(
              "Transfer refused: The member's designation is not allowed in the target branch."
            );
          }
        }
      }

      // The gym's rules for the mobile and reference number apply to what this request sets.
      const profile = profileForUpdate(dto, emp);
      await assertContactRules(
        tx,
        organizationId,
        await loadGymRules(tx, organizationId),
        {
          mobile: { value: profile.mobile, touched: dto.mobile !== undefined, changed: profile.mobile !== emp.mobile },
          referenceNo: { value: profile.reference_no, touched: dto.referenceNo !== undefined, changed: profile.reference_no !== emp.reference_no },
        },
        memberId
      );

      // Execute update on Member
      const [updated] = await tx
        .update(members)
        .set({
          first_name: dto.firstName !== undefined ? dto.firstName.trim() : emp.first_name,
          last_name:
            dto.lastName !== undefined ? (dto.lastName ? dto.lastName.trim() : null) : emp.last_name,
          email:
            dto.email !== undefined
              ? dto.email
                ? dto.email.trim().toLowerCase()
                : null
              : emp.email,
          phone:
            dto.phone !== undefined ? (dto.phone ? dto.phone.trim() : null) : emp.phone,
          ...profile,
          branch_id: targetBranchId,
          department_id: targetDeptId,
          designation_id: targetDesigId,
          join_date: dto.joinDate !== undefined ? dto.joinDate : emp.join_date,
          end_date: dto.endDate !== undefined ? dto.endDate : emp.end_date,
          status: newStatus as "ACTIVE" | "INACTIVE" | "TERMINATED",
          updated_at: new Date(),
        })
        .where(eq(members.id, memberId))
        .returning();

      // Name, branch or status may have changed: add, update or remove them on the machines.
      await this.deviceUsers.planMembers(tx, organizationId, [memberId]);

      return updated;
    });
  }

  // =========================================================================
  // 3. QUERY MEMBERS (With Branch, Dept, Designation, and Status Filters)
  // =========================================================================
  /** WHERE conditions shared by the page query, its count, and the options query. */
  private memberConditions(organizationId: string, filters?: MemberFilters) {
    const conditions = [eq(members.organization_id, organizationId)];

    const inScope = filters?.scope ? memberWhere(filters.scope) : undefined;
    if (inScope) conditions.push(inScope);

    if (filters?.branchId && filters.branchId !== "ALL") {
      conditions.push(eq(members.branch_id, filters.branchId));
    }

    if (filters?.departmentId && filters.departmentId !== "ALL") {
      conditions.push(eq(members.department_id, filters.departmentId));
    }

    if (filters?.status && filters.status !== "ALL") {
      conditions.push(
        eq(members.status, filters.status as "ACTIVE" | "INACTIVE" | "TERMINATED")
      );
    }

    if (filters?.search && filters.search.trim()) {
      const q = `%${filters.search.trim()}%`;
      conditions.push(
        sql`(${members.first_name} ILIKE ${q} OR ${members.last_name} ILIKE ${q} OR ${members.member_code} ILIKE ${q} OR ${members.device_pin} ILIKE ${q} OR ${members.email} ILIKE ${q} OR ${members.phone} ILIKE ${q})`
      );
    }

    const identity = filters?.identity?.trim();
    if (identity) conditions.push(sql`(${nameOrCode(identity)} OR ${members.device_pin} = ${identity})`);

    return conditions;
  }

  private queryMembers(
    conditions: ReturnType<MembersService["memberConditions"]>,
    window: { limit: number; offset: number }
  ) {
    return this.databaseService.db
      .select({
        id: members.id,
        organizationId: members.organization_id,
        memberCode: members.member_code,
        devicePin: members.device_pin,
        firstName: members.first_name,
        lastName: members.last_name,
        email: members.email,
        phone: members.phone,
        mobile: members.mobile,
        gender: members.gender,
        birthDate: members.birth_date,
        passportNo: members.passport_no,
        nationality: members.nationality,
        nationalId: members.national_id,
        idExpiryDate: members.id_expiry_date,
        address: members.address,
        city: members.city,
        emergencyContactName: members.emergency_contact_name,
        emergencyContactPhone: members.emergency_contact_phone,
        bloodGroup: members.blood_group,
        heightCm: members.height_cm,
        weightKg: members.weight_kg,
        medicalNotes: members.medical_notes,
        fitnessGoal: members.fitness_goal,
        source: members.source,
        notes: members.notes,
        referenceNo: members.reference_no,
        cardNo: members.card_no,
        whatsappOptIn: members.whatsapp_opt_in,
        devicePrivilege: members.device_privilege,
        photoUpdatedAt: member_photos.updated_at,
        branchId: members.branch_id,
        branchName: branches.name,
        departmentId: members.department_id,
        departmentName: departments.name,
        designationId: members.designation_id,
        designationName: designations.name,
        joinDate: members.join_date,
        endDate: members.end_date,
        status: members.status,
        createdAt: members.created_at,
        updatedAt: members.updated_at,
      })
      .from(members)
      .innerJoin(branches, eq(members.branch_id, branches.id))
      .innerJoin(departments, eq(members.department_id, departments.id))
      .leftJoin(designations, eq(members.designation_id, designations.id))
      .leftJoin(member_photos, eq(member_photos.member_id, members.id))
      .where(and(...conditions))
      // id breaks ties so pages never overlap or skip rows
      .orderBy(sql`${members.created_at} DESC, ${members.id} DESC`)
      .limit(window.limit)
      .offset(window.offset);
  }

  /**
   * Deletes a member who has no login linked. Their punches stay in the log, unmatched. Returns what the caller needs to clean up.
   */
  async deleteMember(organizationId: string, memberId: string, actorUserId: string) {
    return this.databaseService.db.transaction(async (tx) => {
      const [emp] = await tx
        .select({ id: members.id, code: members.member_code, pin: members.device_pin, branchId: members.branch_id, firstName: members.first_name, lastName: members.last_name })
        .from(members)
        .where(and(eq(members.id, memberId), eq(members.organization_id, organizationId)))
        .for("update");
      if (!emp) throw new NotFoundException("Member not found in this organization");

      const [{ n: logins }] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(users)
        .where(eq(users.member_id, memberId));
      if (logins > 0) {
        throw new ConflictException("A login account is linked to this member. Unlink or delete the account first (Settings > Accounts).");
      }

      try {
        await tx.delete(members).where(eq(members.id, memberId));
      } catch (err) {
        // 23001 / 23503: memberships, payments, invoices or other records still point at this member.
        const code = (err as { cause?: { code?: string }; code?: string }).cause?.code ?? (err as { code?: string }).code;
        if (code === "23001" || code === "23503") {
          throw new ConflictException("This member has memberships, payments or other records, so they cannot be deleted. Use End employment instead: the history is kept.");
        }
        throw err;
      }
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actorUserId,
        action: "MEMBER_DELETED",
        entity: "members",
        entity_id: memberId,
        details: { memberCode: emp.code, devicePin: emp.pin, name: [emp.firstName, emp.lastName].filter(Boolean).join(" ") },
      });
      return { memberCode: emp.code, devicePin: emp.pin, branchId: emp.branchId };
    });
  }

  /** One page of members plus the total number of matches. */
  async getMembers(
    organizationId: string,
    filters?: MemberFilters,
    page = 1,
    pageSize = DEFAULT_PAGE_SIZE
  ) {
    const size = Math.min(Math.max(Math.floor(pageSize) || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
    const current = Math.max(Math.floor(page) || 1, 1);
    const conditions = this.memberConditions(organizationId, filters);

    const [items, [{ total }]] = await Promise.all([
      this.queryMembers(conditions, { limit: size, offset: (current - 1) * size }),
      this.databaseService.db
        .select({ total: sql<number>`count(*)::int` })
        .from(members)
        .where(and(...conditions)),
    ]);

    return { items, total, page: current, pageSize: size };
  }

  static readonly EXPORT_COLUMNS: ReportColumn[] = [
    { key: "memberCode", label: "Member code", type: "text" },
    { key: "devicePin", label: "User ID", type: "text" },
    { key: "name", label: "Name", type: "text" },
    { key: "gender", label: "Gender", type: "text" },
    { key: "phone", label: "Phone", type: "text" },
    { key: "mobile", label: "Mobile", type: "text" },
    { key: "email", label: "Email", type: "text" },
    { key: "branchName", label: "Branch", type: "text" },
    { key: "departmentName", label: "Department", type: "text" },
    { key: "birthDate", label: "Birth date", type: "date" },
    { key: "referenceNo", label: "Reference number", type: "text" },
    { key: "cardNo", label: "Card number", type: "text" },
    { key: "joinDate", label: "Joined", type: "date" },
    { key: "endDate", label: "Ended", type: "date" },
    { key: "status", label: "Status", type: "text" },
  ];

  /** The filtered members as an Excel file (the first 10,000, same filters as the list). */
  async exportExcel(organizationId: string, filters?: MemberFilters): Promise<Buffer> {
    const conditions = this.memberConditions(organizationId, filters);
    const rows: ReportRow[] = [];
    for (let offset = 0; offset < EXPORT_LIMIT; offset += MAX_PAGE_SIZE) {
      const batch = await this.queryMembers(conditions, { limit: Math.min(MAX_PAGE_SIZE, EXPORT_LIMIT - offset), offset });
      for (const m of batch) {
        rows.push({
          memberCode: m.memberCode,
          devicePin: m.devicePin,
          name: [m.firstName, m.lastName].filter(Boolean).join(" "),
          gender: m.gender ?? "",
          phone: m.phone ?? "",
          mobile: m.mobile ?? "",
          email: m.email ?? "",
          branchName: m.branchName,
          departmentName: m.departmentName,
          birthDate: m.birthDate ?? "",
          referenceNo: m.referenceNo ?? "",
          cardNo: m.cardNo ?? "",
          joinDate: m.joinDate ?? "",
          endDate: m.endDate ?? "",
          status: m.status,
        });
      }
      if (batch.length < MAX_PAGE_SIZE) break;
    }
    return reportToXlsx("Members", MembersService.EXPORT_COLUMNS, rows);
  }

  /**
   * Compact, capped list for pickers (group members, user-to-member link) that
   * need every member rather than one page.
   */
  /** The gym rules a member form needs (what is automatic, what is required). Not the whole settings. */
  async formRules(organizationId: string) {
    const rules = await loadGymRules(this.databaseService.db, organizationId);
    return {
      autoMemberCode: rules.autoMemberCode,
      memberCodePrefix: rules.memberCodePrefix,
      autoCardNo: rules.autoCardNo,
      requireMobile: rules.requireMobile,
      requireReferenceNo: rules.requireReferenceNo,
    };
  }

  async getMemberOptions(organizationId: string, scope?: ResolvedScope) {
    return this.queryMembers(this.memberConditions(organizationId, { scope }), {
      limit: OPTIONS_LIMIT,
      offset: 0,
    });
  }

  /** Is this member within the person's data access (branch, department, group or self)? */
  /** Stops (or restarts) the automatic WhatsApp messages to one member. */
  async setWhatsappOptIn(organizationId: string, memberId: string, optIn: boolean): Promise<void> {
    await this.databaseService.db
      .update(members)
      .set({ whatsapp_opt_in: optIn, updated_at: new Date() })
      .where(and(eq(members.id, memberId), eq(members.organization_id, organizationId)));
  }

  async isInScope(organizationId: string, memberId: string, scope: ResolvedScope): Promise<boolean> {
    const [row] = await this.databaseService.db
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.id, memberId), eq(members.organization_id, organizationId), memberWhere(scope)))
      .limit(1);
    return Boolean(row);
  }

  async getMemberById(organizationId: string, memberId: string) {
    const [row] = await this.databaseService.db
      .select({
        id: members.id,
        organizationId: members.organization_id,
        memberCode: members.member_code,
        devicePin: members.device_pin,
        firstName: members.first_name,
        lastName: members.last_name,
        email: members.email,
        phone: members.phone,
        mobile: members.mobile,
        gender: members.gender,
        birthDate: members.birth_date,
        passportNo: members.passport_no,
        nationality: members.nationality,
        nationalId: members.national_id,
        idExpiryDate: members.id_expiry_date,
        address: members.address,
        city: members.city,
        emergencyContactName: members.emergency_contact_name,
        emergencyContactPhone: members.emergency_contact_phone,
        bloodGroup: members.blood_group,
        heightCm: members.height_cm,
        weightKg: members.weight_kg,
        medicalNotes: members.medical_notes,
        fitnessGoal: members.fitness_goal,
        source: members.source,
        notes: members.notes,
        referenceNo: members.reference_no,
        cardNo: members.card_no,
        whatsappOptIn: members.whatsapp_opt_in,
        devicePrivilege: members.device_privilege,
        photoUpdatedAt: member_photos.updated_at,
        branchId: members.branch_id,
        branchName: branches.name,
        departmentId: members.department_id,
        departmentName: departments.name,
        designationId: members.designation_id,
        designationName: designations.name,
        joinDate: members.join_date,
        endDate: members.end_date,
        status: members.status,
        createdAt: members.created_at,
        updatedAt: members.updated_at,
      })
      .from(members)
      .innerJoin(branches, eq(members.branch_id, branches.id))
      .innerJoin(departments, eq(members.department_id, departments.id))
      .leftJoin(designations, eq(members.designation_id, designations.id))
      .leftJoin(member_photos, eq(member_photos.member_id, members.id))
      .where(
        and(
          eq(members.id, memberId),
          eq(members.organization_id, organizationId)
        )
      );

    if (!row) {
      throw new NotFoundException("Member not found in this organization");
    }

    return row;
  }
}
