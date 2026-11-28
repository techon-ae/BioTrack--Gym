import { BadRequestException, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { audit_logs, superAdmins, users, and, eq, sql } from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { applyNewPassword } from "../../common/utils/apply-password";
import { clearTwoStep } from "../../common/utils/clear-two-step";
import { assertPasswordAllowed } from "../../common/utils/password-rule";

/** Passwords the Super Admin sets: their own, and a locked-out company admin's. */
@Injectable()
export class SuperAdminPasswordService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly jwtService: JwtService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** Changes the Super Admin's own password and returns a new token: every older one stops working. */
  async changeOwn(adminId: string, current: string, next: string): Promise<string> {
    const [admin] = await this.db.select().from(superAdmins).where(eq(superAdmins.id, adminId));
    if (!admin) throw new UnauthorizedException("Sign in again.");
    if (!(await bcrypt.compare(current, admin.password_hash))) throw new BadRequestException("Your current password is not correct.");
    if (current === next) throw new BadRequestException("Choose a password different from the current one.");
    assertPasswordAllowed(next);
    const passwordHash = await bcrypt.hash(next, 10);
    const version = await this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(superAdmins)
        .set({
          password_hash: passwordHash,
          token_version: sql`${superAdmins.token_version} + 1`,
          failed_login_count: 0,
          locked_until: null,
          updated_at: new Date(),
        })
        .where(eq(superAdmins.id, adminId))
        .returning({ version: superAdmins.token_version });
      await tx.insert(audit_logs).values({
        super_admin_id: adminId,
        action: "SUPER_ADMIN_PASSWORD_CHANGED",
        entity: "super_admins",
        entity_id: adminId,
        details: { email: admin.email },
      });
      return updated.version;
    });
    return this.jwtService.sign({ sub: admin.id, email: admin.email, name: admin.name, isSuperAdmin: true, version });
  }

  /** Sets a new password for one company admin and signs that account out everywhere. */
  async resetCompanyAdmin(adminId: string, organizationId: string, userId: string, password: string, turnOffTwoStep = false) {
    const [target] = await this.db
      .select({ id: users.id, email: users.email, username: users.username })
      .from(users)
      .where(and(eq(users.id, userId), eq(users.organization_id, organizationId), eq(users.role, "COMPANY_ADMIN")));
    if (!target) throw new NotFoundException("Company admin not found.");
    assertPasswordAllowed(password);
    const name = target.email ?? target.username;
    await this.db.transaction(async (tx) => {
      await applyNewPassword(tx, target.id, password);
      if (turnOffTwoStep) await clearTwoStep(tx, target.id);
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        super_admin_id: adminId,
        action: "COMPANY_ADMIN_PASSWORD_RESET",
        entity: "users",
        entity_id: target.id,
        details: { username: name, turnOffTwoStep },
      });
    });
    return { message: `Password set for "${name}". They were signed out everywhere.` };
  }
}
