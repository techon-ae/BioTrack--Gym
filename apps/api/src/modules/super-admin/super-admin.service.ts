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
  desc,
  and,
  sql,
} from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { SuperAdminLoginDto, CreateCompanyDto } from "./dto";
import { DEFAULT_PASSWORD_LEVEL, passwordProblem } from "@biometric/shared";

@Injectable()
export class SuperAdminService {
  private readonly logger = new Logger(SuperAdminService.name);

  constructor(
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

  async getCompanies() {
    const orgs = await this.databaseService.db
      .select()
      .from(organizations)
      .orderBy(desc(organizations.created_at));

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
          .where(eq(employees.organization_id, org.id));

        const deviceCount = await this.databaseService.db
          .select({ id: devices.id })
          .from(devices)
          .where(and(eq(devices.organization_id, org.id), sql`${devices.removed_at} IS NULL`));

        return {
          id: org.id,
          name: org.name,
          slug: org.slug,
          status: org.status,
          timezone: org.default_timezone,
          planCode: org.plan_code || "PRO",
          maxBranches: org.max_branches,
          maxEmployees: org.max_employees,
          maxDevices: org.max_devices,
          usage: {
            branches: branchCount.length,
            employees: employeeCount.length,
            devices: deviceCount.length,
          },
          trialEndsAt: org.trial_ends_at,
          suspendedAt: org.suspended_at,
          createdAt: org.created_at,
        };
      }),
    );

    return results;
  }

  async createCompany(dto: CreateCompanyDto, adminId: string) {
    const slug = dto.slug.toLowerCase().trim();

    // Check if Corporate ID / slug already exists
    const existing = await this.databaseService.db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.slug, slug))
      .limit(1);

    if (existing.length > 0) {
      throw new ConflictException(`Corporate ID '${slug}' is already taken. Please choose another.`);
    }

    return await this.databaseService.db.transaction(async (tx) => {
      // 1. Create Organization
      const [newOrg] = await tx
        .insert(organizations)
        .values({
          name: dto.name.trim(),
          slug,
          status: "ACTIVE",
          default_timezone: dto.defaultTimezone || "Asia/Kolkata",
          plan_code: dto.planCode || "PRO",
          max_branches: dto.maxBranches,
          max_employees: dto.maxEmployees,
          max_devices: dto.maxDevices,
          trial_ends_at: dto.trialEndsAt ? new Date(dto.trialEndsAt) : null,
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
          timezone: dto.defaultTimezone || "Asia/Kolkata",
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
      // A new company starts with the default rule; its administrator can change it afterwards.
      const weak = passwordProblem(starterPassword, DEFAULT_PASSWORD_LEVEL, "admin");
      if (weak) throw new BadRequestException(weak);
      const hashedPassword = await bcrypt.hash(starterPassword, 10);

      const [adminUser] = await tx
        .insert(users)
        .values({
          organization_id: newOrg.id,
          username: "admin",
          email: dto.firstAdminEmail.toLowerCase().trim(),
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
          planCode: newOrg.plan_code,
          firstAdminEmail: adminUser.email,
        },
      });

      return {
        company: newOrg,
        initialAdmin: {
          username: adminUser.username,
          email: adminUser.email,
          temporaryPassword: starterPassword,
        },
      };
    });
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

  async releaseDeviceSerial(serialNumber: string, adminId: string) {
    const [device] = await this.databaseService.db
      .select()
      .from(devices)
      .where(and(eq(devices.serial_number, serialNumber.trim()), sql`${devices.removed_at} IS NULL`))
      .limit(1);

    if (!device) {
      throw new NotFoundException(`No device found with serial number '${serialNumber}'`);
    }

    await this.databaseService.db.transaction(async (tx) => {
      await tx
        .update(devices)
        .set({ is_active: false })
        .where(eq(devices.id, device.id));

      await tx.insert(audit_logs).values({
        super_admin_id: adminId,
        organization_id: device.organization_id,
        action: "RELEASE_DEVICE_SERIAL",
        entity: "devices",
        entity_id: device.id,
        details: { serialNumber, previousOrganizationId: device.organization_id },
      });
    });

    return { message: `Device serial '${serialNumber}' has been successfully released.` };
  }
}
