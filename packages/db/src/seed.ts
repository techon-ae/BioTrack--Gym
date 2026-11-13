import * as bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";
import { createDbConnection } from "./client";

// Auto-load .env if present and not already provided
if (!process.env.DATABASE_URL) {
  const envCandidates = [
    path.resolve(process.cwd(), "apps/api/.env"),
    path.resolve(process.cwd(), "../../apps/api/.env"),
    path.resolve(__dirname, "../../apps/api/.env"),
  ];
  for (const p of envCandidates) {
    if (fs.existsSync(p) && typeof (process as any).loadEnvFile === "function") {
      (process as any).loadEnvFile(p);
      break;
    }
  }
}
import {
  organizations,
  branches,
  departments,
  designations,
  employees,
  superAdmins,
  users,
  rolePermissions,
  rule_sets,
} from "./schema";
import { eq, and, sql } from "drizzle-orm";
import { defaultGlobalRuleSet } from "./rules-defaults";

async function runSeed() {
  console.log("🌱 Starting Comprehensive Database Seed for Multi-Role Testing...");

  const db = createDbConnection();

  try {
    // Standard test password for all test accounts: "admin123"
    const standardPassword = "admin123";
    const hashedPassword = await bcrypt.hash(standardPassword, 10);

    // =========================================================================
    // 1. SEED SUPER ADMIN
    // =========================================================================
    const defaultSuperAdminEmail = "superadmin@mphasis.com";
    const [existingSuperAdmin] = await db
      .select({ id: superAdmins.id })
      .from(superAdmins)
      .where(eq(superAdmins.email, defaultSuperAdminEmail))
      .limit(1);

    let superAdminId: string;
    if (existingSuperAdmin) {
      superAdminId = existingSuperAdmin.id;
      await db
        .update(superAdmins)
        .set({ password_hash: hashedPassword, is_active: true })
        .where(eq(superAdmins.id, superAdminId));
      console.log(`ℹ️ Updated Super Administrator password (${defaultSuperAdminEmail})`);
    } else {
      const [newSuperAdmin] = await db
        .insert(superAdmins)
        .values({
          name: "System Super Admin",
          email: defaultSuperAdminEmail,
          password_hash: hashedPassword,
          is_active: true,
        })
        .returning();
      superAdminId = newSuperAdmin.id;
      console.log(`✅ Created Super Admin: ${newSuperAdmin.email}`);
    }

    // =========================================================================
    // 2. SEED DEFAULT ORGANIZATION
    // =========================================================================
    const defaultOrgSlug = "mphasis-demo";
    const [existingOrg] = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.slug, defaultOrgSlug))
      .limit(1);

    let orgId: string;
    if (existingOrg) {
      orgId = existingOrg.id;
      console.log(`ℹ️ Organization (${defaultOrgSlug}) already exists.`);
    } else {
      const [newOrg] = await db
        .insert(organizations)
        .values({
          name: "Mphasis Biometric Global",
          slug: defaultOrgSlug,
          status: "ACTIVE",
          default_timezone: "Asia/Dubai",
          created_by_super_admin_id: superAdminId,
        })
        .returning();
      orgId = newOrg.id;
      console.log(`✅ Created Organization: ${newOrg.name} (${newOrg.slug})`);
    }

    // =========================================================================
    // 3. SEED BRANCHES
    // =========================================================================
    // Branch 1: Abu Dhabi Hub
    let abuDhabiBranchId: string;
    const [existingAbuDhabi] = await db
      .select({ id: branches.id })
      .from(branches)
      .where(and(eq(branches.organization_id, orgId), eq(branches.name, "Abu Dhabi Hub")))
      .limit(1);

    if (existingAbuDhabi) {
      abuDhabiBranchId = existingAbuDhabi.id;
    } else {
      const [adBranch] = await db
        .insert(branches)
        .values({
          organization_id: orgId,
          name: "Abu Dhabi Hub",
          timezone: "Asia/Dubai",
          is_active: true,
        })
        .returning();
      abuDhabiBranchId = adBranch.id;
      console.log(`✅ Created Branch: ${adBranch.name}`);
    }

    // Branch 2: Bangalore HQ
    const [existingBangalore] = await db
      .select({ id: branches.id })
      .from(branches)
      .where(and(eq(branches.organization_id, orgId), eq(branches.name, "Bangalore HQ")))
      .limit(1);

    if (!existingBangalore) {
      await db
        .insert(branches)
        .values({
          organization_id: orgId,
          name: "Bangalore HQ",
          timezone: "Asia/Kolkata",
          is_active: true,
        });
      console.log(`✅ Created Branch: Bangalore HQ`);
    }

    // =========================================================================
    // 4. SEED DEPARTMENT
    // =========================================================================
    let departmentId: string;
    const [existingDept] = await db
      .select({ id: departments.id })
      .from(departments)
      // In the Abu Dhabi branch: names are unique per branch only, and the seeded employees work
      // there, so a same-named department of another branch must not be picked.
      .where(
        and(
          eq(departments.organization_id, orgId),
          eq(departments.branch_id, abuDhabiBranchId),
          eq(departments.name, "Technology & Operations")
        )
      )
      .limit(1);

    if (existingDept) {
      departmentId = existingDept.id;
    } else {
      const [newDept] = await db
        .insert(departments)
        .values({
          organization_id: orgId,
          branch_id: abuDhabiBranchId,
          name: "Technology & Operations",
          is_active: true,
        })
        .returning();
      departmentId = newDept.id;
      console.log(`✅ Created Department: ${newDept.name}`);
    }

    // =========================================================================
    // 5. SEED DESIGNATIONS
    // =========================================================================
    let devDesignationId: string | undefined;
    const [existingDesignation] = await db
      .select({ id: designations.id })
      .from(designations)
      .where(and(eq(designations.organization_id, orgId), eq(designations.name, "Senior Software Engineer")))
      .limit(1);

    if (existingDesignation) {
      devDesignationId = existingDesignation.id;
    } else {
      const [newDesig] = await db
        .insert(designations)
        .values({
          organization_id: orgId,
          name: "Senior Software Engineer",
        })
        .returning();
      devDesignationId = newDesig.id;
      console.log(`✅ Created Designation: ${newDesig.name}`);
    }

    // =========================================================================
    // 6. SEED EMPLOYEES (FOR LINKING TO MANAGER & EMPLOYEE ROLES)
    // =========================================================================
    // Employee 1: John Doe (Standard Employee)
    let johnEmployeeId: string;
    const [existingJohn] = await db
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.organization_id, orgId), eq(employees.employee_code, "EMP-001")))
      .limit(1);

    if (existingJohn) {
      johnEmployeeId = existingJohn.id;
    } else {
      const [john] = await db
        .insert(employees)
        .values({
          organization_id: orgId,
          employee_code: "EMP-001",
          device_pin: "1001",
          first_name: "John",
          last_name: "Doe",
          email: "employee@mphasis.com",
          branch_id: abuDhabiBranchId,
          department_id: departmentId,
          designation_id: devDesignationId,
          status: "ACTIVE",
        })
        .returning();
      johnEmployeeId = john.id;
      console.log(`✅ Created Employee: John Doe (EMP-001, PIN 1001)`);
    }

    // Employee 2: Sarah Manager (Department Manager)
    let sarahEmployeeId: string;
    const [existingSarah] = await db
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.organization_id, orgId), eq(employees.employee_code, "MGR-001")))
      .limit(1);

    if (existingSarah) {
      sarahEmployeeId = existingSarah.id;
    } else {
      const [sarah] = await db
        .insert(employees)
        .values({
          organization_id: orgId,
          employee_code: "MGR-001",
          device_pin: "2001",
          first_name: "Sarah",
          last_name: "Manager",
          email: "manager@mphasis.com",
          branch_id: abuDhabiBranchId,
          department_id: departmentId,
          designation_id: devDesignationId,
          status: "ACTIVE",
        })
        .returning();
      sarahEmployeeId = sarah.id;
      console.log(`✅ Created Employee: Sarah Manager (MGR-001, PIN 2001)`);
    }

    // =========================================================================
    // 7. SEED ALL 5 PORTAL USER ACCOUNTS (PASSWORD: admin123)
    // =========================================================================
    const seedUsers = [
      {
        username: "admin",
        email: "admin@mphasis.com",
        role: "COMPANY_ADMIN" as const,
        branchId: null,
        employeeId: null,
        label: "Company Admin (Master)",
      },
      {
        username: "branchadmin",
        email: "branchadmin@mphasis.com",
        role: "BRANCH_ADMIN" as const,
        branchId: abuDhabiBranchId,
        employeeId: null,
        label: "Branch Admin (Abu Dhabi Hub)",
      },
      {
        username: "hradmin",
        email: "hradmin@mphasis.com",
        role: "HR_ADMIN" as const,
        branchId: null,
        employeeId: null,
        label: "HR Admin (Workforce & Policies)",
      },
      {
        username: "manager",
        email: "manager@mphasis.com",
        role: "MANAGER" as const,
        branchId: abuDhabiBranchId,
        employeeId: sarahEmployeeId,
        label: "Department Manager (Direct Reports)",
      },
      {
        username: "employee",
        email: "employee@mphasis.com",
        role: "EMPLOYEE" as const,
        branchId: abuDhabiBranchId,
        employeeId: johnEmployeeId,
        label: "Staff Employee (Self-Service)",
      },
    ];

    for (const u of seedUsers) {
      const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.organization_id, orgId), eq(users.username, u.username)))
        .limit(1);

      if (existing) {
        await db
          .update(users)
          .set({
            password_hash: hashedPassword,
            role: u.role,
            branch_id: u.branchId,
            employee_id: u.employeeId,
            is_active: true,
          })
          .where(eq(users.id, existing.id));
        console.log(`ℹ️ Updated User [${u.role}]: ${u.username} (Password: ${standardPassword})`);
      } else {
        await db
          .insert(users)
          .values({
            organization_id: orgId,
            username: u.username,
            email: u.email,
            password_hash: hashedPassword,
            role: u.role,
            branch_id: u.branchId,
            employee_id: u.employeeId,
            is_active: true,
          });
        console.log(`✅ Created User [${u.role}]: ${u.username} (Password: ${standardPassword})`);
      }
    }

    // =========================================================================
    // 8. SEED GLOBAL RULE SETS (AREA E)
    // =========================================================================
    // The demo company gets sample late and overtime rules; every other company
    // without a GLOBAL rule set gets the plain default. The unique index on one
    // GLOBAL per company makes this safe to run again.
    await db
      .insert(rule_sets)
      .values({
        ...defaultGlobalRuleSet(orgId),
        late_half_day_from_min: 60,
        late_full_day_from_min: 120,
        overtime_mode: "APPROVAL",
        weekend_ot_enabled: true,
        holiday_ot_enabled: true,
      })
      .onConflictDoNothing();

    const orgsWithoutGlobal = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(
        sql`NOT EXISTS (SELECT 1 FROM ${rule_sets} WHERE ${rule_sets.organization_id} = ${organizations.id} AND ${rule_sets.scope} = 'GLOBAL')`
      );
    if (orgsWithoutGlobal.length > 0) {
      await db
        .insert(rule_sets)
        .values(orgsWithoutGlobal.map((o) => defaultGlobalRuleSet(o.id)))
        .onConflictDoNothing();
      console.log(`✅ Created GLOBAL rule set for ${orgsWithoutGlobal.length} company(ies)`);
    }

    // =========================================================================
    // 9. SEED DEFAULT ROLE PERMISSIONS (AREA B)
    // =========================================================================
    const rolesList = ["BRANCH_ADMIN", "HR_ADMIN", "MANAGER", "EMPLOYEE"] as const;
    for (const r of rolesList) {
      const [existingPerm] = await db
        .select({ id: rolePermissions.id })
        .from(rolePermissions)
        .where(and(eq(rolePermissions.organization_id, orgId), eq(rolePermissions.role, r)))
        .limit(1);

      if (!existingPerm) {
        await db.insert(rolePermissions).values({
          organization_id: orgId,
          role: r,
          can_manage_structure: r === "BRANCH_ADMIN",
          can_manage_workforce: r === "BRANCH_ADMIN" || r === "HR_ADMIN",
          can_manage_devices: r === "BRANCH_ADMIN",
          can_manage_shifts: r === "HR_ADMIN",
          can_approve_requests: r === "BRANCH_ADMIN" || r === "HR_ADMIN" || r === "MANAGER",
          can_export_reports: r === "BRANCH_ADMIN" || r === "HR_ADMIN",
          can_view_punches: r === "BRANCH_ADMIN" || r === "HR_ADMIN",
        });
      }
    }
    console.log(`✅ Role Permissions verified`);

    console.log("\n=======================================================");
    console.log("🎉 ALL ROLES SEEDED SUCCESSFULLY WITH SIMPLE CREDENTIALS");
    console.log("=======================================================");
    console.log("Corporate ID: mphasis-demo");
    console.log("Shared Password: admin123 (min 6 characters, easy to test)\n");
    console.log("1. Super Admin:    superadmin@mphasis.com / admin123 (URL: /super-admin)");
    console.log("2. Company Admin:  admin                  / admin123 (Full Master Superuser)");
    console.log("3. Branch Admin:   branchadmin            / admin123 (Scoped to Abu Dhabi Hub)");
    console.log("4. HR Admin:       hradmin                / admin123 (Workforce & Policy Authority)");
    console.log("5. Dept Manager:   manager                / admin123 (Direct Reports & Approvals)");
    console.log("6. Staff Employee: employee               / admin123 (John Doe, PIN 1001)");
    console.log("=======================================================\n");

    process.exit(0);
  } catch (error) {
    console.error("❌ Database seeding failed:", error);
    process.exit(1);
  }
}

runSeed();
