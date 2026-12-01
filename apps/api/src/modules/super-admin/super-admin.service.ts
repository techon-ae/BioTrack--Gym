import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
  BadRequestException,
  Logger,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import {
  superAdmins,
  organizations,
  branches,
  departments,
  rule_sets,
  defaultGlobalRuleSet,
  users,
  sessions,
  audit_logs,
  devices,
  employees,
  eq,
  asc,
  desc,
  and,
  sql,
} from "@biometric/db";
import { DevicesService } from "../devices/devices.service";
import { DeviceLiveStatus } from "../device-sync/device-sync-signal";
import { DatabaseService } from "../../database/database.service";
import { SuperAdminLoginDto, CreateCompanyDto, CompanySettingsDto } from "./dto";
import { CompanyExpiryService } from "./company-expiry.service";
import { localDateOf, passwordProblem } from "@biometric/shared";
import { usernameFor } from "../../common/utils/internal-username";

@Injectable()
export class SuperAdminService {
  private readonly logger = new Logger(SuperAdminService.name);

  constructor(
    private readonly expiry: CompanyExpiryService,
    private readonly devicesService: DevicesService,
    private readonly live: DeviceLiveStatus,
    private readonly databaseService: DatabaseService,
    private readonly jwtService: JwtService,
  ) {}

  async login(dto: SuperAdminLoginDto) {
    const email = dto.email.toLowerCase().trim();

    const [admin] = await this.databaseService.db
      .select()
      .from(superAdmins)
      .where(eq(superAdmins.email, email))
      .limit(1);

    if (!admin) {
      throw new UnauthorizedException("Invalid super admin credentials");
    }

    if (!admin.is_active) {
      throw new UnauthorizedException("Super Admin account has been disabled");
    }

    if (admin.locked_until && new Date(admin.locked_until) > new Date()) {
      throw new UnauthorizedException("Account is temporarily locked. Try again later.");
    }

    const isMatch = await bcrypt.compare(dto.password, admin.password_hash);
    if (!isMatch) {
      await this.databaseService.db
        .update(superAdmins)
        .set({
          failed_login_count: (admin.failed_login_count || 0) + 1,
          locked_until:
            admin.failed_login_count >= 4
              ? new Date(Date.now() + 15 * 60 * 1000)
              : null,
        })
        .where(eq(superAdmins.id, admin.id));

      throw new UnauthorizedException("Invalid super admin credentials");
    }

    // Success: Reset lock and update login time
    await this.databaseService.db
      .update(superAdmins)
      .set({
        failed_login_count: 0,
        locked_until: null,
        last_login_at: new Date(),
      })
      .where(eq(superAdmins.id, admin.id));

    // Audit log
    await this.databaseService.db.insert(audit_logs).values({
      super_admin_id: admin.id,
      action: "SUPER_ADMIN_LOGIN",
      entity: "super_admins",
      entity_id: admin.id,
      details: { email: admin.email },
    });

    const payload = {
      sub: admin.id,
      email: admin.email,
      name: admin.name,
      isSuperAdmin: true,
      version: admin.token_version,
    };

    const token = this.jwtService.sign(payload);
    return {
      token,
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
      },
    };
  }

  /** Ends every token this super admin holds. A missing or unreadable token is left alone. */
  async logout(token: string | null) {
    if (!token) return;
    let payload: { sub?: string; isSuperAdmin?: boolean };
    try {
      payload = this.jwtService.verify(token);
    } catch {
      return;
    }
    if (!payload.isSuperAdmin || !payload.sub) return;
    await this.databaseService.db
      .update(superAdmins)
      .set({ token_version: sql`${superAdmins.token_version} + 1`, updated_at: new Date() })
      .where(eq(superAdmins.id, payload.sub));
  }

  async getCompanies() {
    const orgs = await this.databaseService.db
      .select()
      .from(organizations)
      .orderBy(desc(organizations.created_at));

    // Who signs in to run each company, oldest account first.
    const admins = await this.databaseService.db
      .select({ orgId: users.organization_id, id: users.id, email: users.email, username: users.username })
      .from(users)
      .where(and(eq(users.role, "COMPANY_ADMIN"), eq(users.is_active, true)))
      .orderBy(asc(users.created_at));

    // Calculate usage metrics per company
    const results = await Promise.all(
      orgs.map(async (org) => {
        const branchCount = await this.databaseService.db
          .select({ id: branches.id })
          .from(branches)
          .where(eq(branches.organization_id, org.id));

        const employeeCount = await this.databaseService.db
          .select({ id: employees.id })
          .from(employees)
          .where(and(eq(employees.organization_id, org.id), eq(employees.status, "ACTIVE")));

        const deviceCount = await this.databaseService.db
          .select({ id: devices.id })
          .from(devices)
          .where(and(eq(devices.organization_id, org.id), sql`${devices.removed_at} IS NULL`));

        return {
          id: org.id,
          name: org.name,
          slug: org.slug,
          adminEmails: admins.flatMap((a) => (a.orgId === org.id && a.email ? [a.email] : [])),
          admins: admins.filter((a) => a.orgId === org.id).map((a) => ({ id: a.id, email: a.email ?? a.username })),
          status: org.status,
          timezone: org.default_timezone,
          price: org.price === null ? null : Number(org.price),
          currency: org.currency,
          validUntil: org.valid_until,
          maxBranches: org.max_branches,
          maxEmployees: org.max_employees,
          maxDevices: org.max_devices,
          assistantEnabled: org.assistant_enabled,
          mobileAppEnabled: org.mobile_app_enabled,
          usage: {
            branches: branchCount.length,
            employees: employeeCount.length,
            devices: deviceCount.length,
          },
          suspendedAt: org.suspended_at,
          suspendedForExpiry: org.suspended_for_expiry,
          createdAt: org.created_at,
        };
      }),
    );

    return results;
  }

  /** A company code made from the name, with a number added until nobody else has it. */
  private async freeSlug(name: string): Promise<string> {
    const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).replace(/-+$/, "");
    const stem = base.length >= 3 ? base : `company${base ? `-${base}` : ""}`;
    for (let n = 1; ; n++) {
      const slug = n === 1 ? stem : `${stem}-${n}`;
      const [taken] = await this.databaseService.db.select({ id: organizations.id }).from(organizations).where(eq(organizations.slug, slug)).limit(1);
      if (!taken) return slug;
    }
  }

  /** The company settings as columns, after checking them. */
  private settings(
    dto: CompanySettingsDto,
    before?: { timeZone: string; validUntil: string | null; assistantEnabled: boolean; mobileAppEnabled: boolean }
  ) {
    const timeZone = dto.defaultTimezone || before?.timeZone || "Asia/Dubai";
    try {
      new Intl.DateTimeFormat("en", { timeZone });
    } catch {
      throw new BadRequestException(`"${timeZone}" is not a time zone.`);
    }
    const validUntil = dto.validUntil || null;
    if (validUntil) {
      const date = new Date(`${validUntil}T00:00:00Z`);
      if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== validUntil) {
        throw new BadRequestException("Enter a real date.");
      }
      // A date that is already over would suspend the company the moment it is saved. An old date left
      // as it was may stay, so an ended company can still be edited.
      if (validUntil !== before?.validUntil && validUntil < localDateOf(new Date(), timeZone)) {
        throw new BadRequestException("The end date is already past.");
      }
    }
    return {
      name: dto.name.trim(),
      default_timezone: timeZone,
      max_branches: dto.maxBranches ?? null,
      max_employees: dto.maxEmployees ?? null,
      max_devices: dto.maxDevices ?? null,
      price: dto.price === undefined || dto.price === null ? null : dto.price.toFixed(2),
      currency: dto.currency || "AED",
      valid_until: validUntil,
      assistant_enabled: dto.assistantEnabled ?? before?.assistantEnabled ?? false,
      mobile_app_enabled: dto.mobileAppEnabled ?? before?.mobileAppEnabled ?? false,
    };
  }

  async updateCompany(companyId: string, dto: CompanySettingsDto, adminId: string) {
    const [org] = await this.databaseService.db.select().from(organizations).where(eq(organizations.id, companyId)).limit(1);
    if (!org) throw new NotFoundException("Company not found");
    const values = this.settings(dto, {
      timeZone: org.default_timezone,
      validUntil: org.valid_until,
      assistantEnabled: org.assistant_enabled,
      mobileAppEnabled: org.mobile_app_enabled,
    });

    await this.databaseService.db.transaction(async (tx) => {
      await tx.update(organizations).set({ ...values, updated_at: new Date() }).where(eq(organizations.id, companyId));
      await tx.insert(audit_logs).values({
        super_admin_id: adminId,
        organization_id: companyId,
        action: "COMPANY_UPDATED",
        entity: "organizations",
        entity_id: companyId,
        details: {
          name: values.name,
          endDate: values.valid_until,
          maxBranches: values.max_branches,
          maxEmployees: values.max_employees,
          maxDevices: values.max_devices,
          price: values.price,
          currency: values.currency,
          aiAssistant: values.assistant_enabled ? "On" : "Off",
          mobileApp: values.mobile_app_enabled ? "On" : "Off",
        },
      });
    });
    // A new end date may bring the company back, or warn about it, at once.
    await this.expiry.check(companyId);
    return { message: `Company '${values.name}' saved.` };
  }

  async createCompany(dto: CreateCompanyDto, adminId: string) {
    const values = this.settings(dto);
    const slug = await this.freeSlug(values.name);

    const created = await this.databaseService.db.transaction(async (tx) => {
      // 1. Create Organization
      const [newOrg] = await tx
        .insert(organizations)
        .values({
          ...values,
          slug,
          status: "ACTIVE",
          created_by_super_admin_id: adminId,
        })
        .returning();

      // 2. Create Default Global Rule Set
      await tx.insert(rule_sets).values(defaultGlobalRuleSet(newOrg.id));

      // 3. Create Default Branch
      const [mainBranch] = await tx
        .insert(branches)
        .values({
          organization_id: newOrg.id,
          name: "Main Branch",
          timezone: values.default_timezone,
          is_active: true,
        })
        .returning();

      // 4. Create Default Department
      await tx.insert(departments).values({
        organization_id: newOrg.id,
        branch_id: mainBranch.id,
        name: "General",
        is_active: true,
      });

      // 5. Create Initial Company Administrator
      const starterPassword = dto.firstAdminPassword || "Admin@123";
      const weak = passwordProblem(starterPassword);
      if (weak) throw new BadRequestException(weak);
      const hashedPassword = await bcrypt.hash(starterPassword, 10);

      const email = dto.firstAdminEmail.toLowerCase().trim();
      const [adminUser] = await tx
        .insert(users)
        .values({
          organization_id: newOrg.id,
          username: usernameFor(email),
          email,
          password_hash: hashedPassword,
          role: "COMPANY_ADMIN",
          is_active: true,
        })
        .returning();

      // 6. Audit Log
      await tx.insert(audit_logs).values({
        super_admin_id: adminId,
        organization_id: newOrg.id,
        action: "PROVISION_COMPANY",
        entity: "organizations",
        entity_id: newOrg.id,
        details: {
          name: newOrg.name,
          slug: newOrg.slug,
          firstAdminEmail: adminUser.email,
        },
      });

      return {
        company: newOrg,
        initialAdmin: {
          email: adminUser.email,
          temporaryPassword: starterPassword,
        },
      };
    });
    await this.expiry.check(created.company.id);
    return created;
  }

  async suspendCompany(companyId: string, adminId: string) {
    const [org] = await this.databaseService.db
      .select()
      .from(organizations)
      .where(eq(organizations.id, companyId))
      .limit(1);

    if (!org) {
      throw new NotFoundException("Company not found");
    }

    await this.databaseService.db.transaction(async (tx) => {
      // Set status to SUSPENDED
      await tx
        .update(organizations)
        .set({
          status: "SUSPENDED",
          suspended_at: new Date(),
          // By hand: moving the end date does not bring it back.
          suspended_for_expiry: false,
        })
        .where(eq(organizations.id, companyId));

      // Revoke all active web sessions for this company
      await tx
        .update(sessions)
        .set({ revoked_at: new Date() })
        .where(eq(sessions.organization_id, companyId));

      // Audit Log
      await tx.insert(audit_logs).values({
        super_admin_id: adminId,
        organization_id: companyId,
        action: "SUSPEND_COMPANY",
        entity: "organizations",
        entity_id: companyId,
        details: { previousStatus: org.status },
      });
    });

    return { message: `Company '${org.name}' has been suspended and all sessions revoked.` };
  }

  async reactivateCompany(companyId: string, adminId: string) {
    const [org] = await this.databaseService.db
      .select()
      .from(organizations)
      .where(eq(organizations.id, companyId))
      .limit(1);

    if (!org) {
      throw new NotFoundException("Company not found");
    }

    await this.databaseService.db.transaction(async (tx) => {
      await tx
        .update(organizations)
        .set({
          status: "ACTIVE",
          suspended_at: null,
          suspended_for_expiry: false,
        })
        .where(eq(organizations.id, companyId));

      await tx.insert(audit_logs).values({
        super_admin_id: adminId,
        organization_id: companyId,
        action: "REACTIVATE_COMPANY",
        entity: "organizations",
        entity_id: companyId,
      });
    });

    return { message: `Company '${org.name}' is now active.` };
  }

  /** Every device that is registered now, with its company and branch. */
  async getDevices() {
    const rows = await this.databaseService.db
      .select({
        id: devices.id,
        name: devices.name,
        serialNumber: devices.serial_number,
        companyName: organizations.name,
        companySlug: organizations.slug,
        branchName: branches.name,
        protocol: devices.protocol,
        ipAddress: devices.ip_address,
        isActive: devices.is_active,
        lastSeenAt: devices.last_seen_at,
        lastSyncError: devices.last_sync_error,
      })
      .from(devices)
      .innerJoin(organizations, eq(devices.organization_id, organizations.id))
      .innerJoin(branches, eq(devices.branch_id, branches.id))
      .where(sql`${devices.removed_at} IS NULL`)
      .orderBy(organizations.name, devices.name);
    return rows.map((row) => ({ ...row, liveOnline: this.live.isOnline(row.id) }));
  }

  async getAuditLogs() {
    return this.databaseService.db
      .select({
        id: audit_logs.id,
        action: audit_logs.action,
        entity: audit_logs.entity,
        details: audit_logs.details,
        ipAddress: audit_logs.ip_address,
        createdAt: audit_logs.created_at,
        companyName: organizations.name,
        username: sql<string | null>`coalesce(${users.email}, ${users.username})`,
        superAdminName: superAdmins.name,
      })
      .from(audit_logs)
      .leftJoin(organizations, eq(audit_logs.organization_id, organizations.id))
      .leftJoin(users, eq(audit_logs.user_id, users.id))
      .leftJoin(superAdmins, eq(audit_logs.super_admin_id, superAdmins.id))
      .orderBy(desc(audit_logs.created_at))
      .limit(200);
  }

  /**
   * Takes a terminal away from its company, so its serial number can be registered again. Its punches
   * stay in that company's history, exactly as when the company removes the device itself.
   */
  async releaseDeviceSerial(serialNumber: string, adminId: string) {
    const [device] = await this.databaseService.db
      .select({ id: devices.id, organizationId: devices.organization_id })
      .from(devices)
      .where(and(eq(devices.serial_number, serialNumber.trim()), sql`${devices.removed_at} IS NULL`))
      .limit(1);

    if (!device) {
      throw new NotFoundException(`No device found with serial number '${serialNumber}'`);
    }

    await this.devicesService.remove(device.organizationId, device.id);
    await this.databaseService.db.insert(audit_logs).values({
      super_admin_id: adminId,
      organization_id: device.organizationId,
      action: "RELEASE_DEVICE_SERIAL",
      entity: "devices",
      entity_id: device.id,
      details: { serialNumber: serialNumber.trim(), previousOrganizationId: device.organizationId },
    });

    return { message: `Device serial '${serialNumber}' is free. Its punches stay in the company's history.` };
  }
}
