import * as bcrypt from "bcryptjs";
import { createDbConnection } from "./client";
import {
  organizations,
  branches,
  departments,
  superAdmins,
  users,
} from "./schema";
import { eq, and } from "drizzle-orm";

async function runSeed() {
  console.log("🌱 Starting database seed with Database Spec v3...");

  const db = createDbConnection();

  try {
    const hashedPassword = await bcrypt.hash("Admin@123", 10);

    // 1. Seed Super Admin
    const defaultSuperAdminEmail = "superadmin@mphasis.com";
    const existingSuperAdmin = await db
      .select({ id: superAdmins.id })
      .from(superAdmins)
      .where(eq(superAdmins.email, defaultSuperAdminEmail))
      .limit(1);

    let superAdminId: string;
    if (existingSuperAdmin.length > 0) {
      superAdminId = existingSuperAdmin[0].id;
      console.log(`ℹ️ Super Administrator (${defaultSuperAdminEmail}) already exists.`);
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

    // 2. Seed Default Organization
    const defaultOrgSlug = "mphasis-demo";
    const existingOrg = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.slug, defaultOrgSlug))
      .limit(1);

    let orgId: string;
    if (existingOrg.length > 0) {
      orgId = existingOrg[0].id;
      console.log(`ℹ️ Organization (${defaultOrgSlug}) already exists.`);
    } else {
      const [newOrg] = await db
        .insert(organizations)
        .values({
          name: "Mphasis Biometric Global",
          slug: defaultOrgSlug,
          status: "ACTIVE",
          default_timezone: "Asia/Kolkata",
          created_by_super_admin_id: superAdminId,
        })
        .returning();
      orgId = newOrg.id;
      console.log(`✅ Created Organization: ${newOrg.name} (${newOrg.slug})`);
    }

    // 3. Seed Default Branch
    const existingBranch = await db
      .select({ id: branches.id })
      .from(branches)
      .where(eq(branches.organization_id, orgId))
      .limit(1);

    let branchId: string;
    if (existingBranch.length > 0) {
      branchId = existingBranch[0].id;
    } else {
      const [newBranch] = await db
        .insert(branches)
        .values({
          organization_id: orgId,
          name: "Bangalore HQ",
          timezone: "Asia/Kolkata",
          is_active: true,
        })
        .returning();
      branchId = newBranch.id;
      console.log(`✅ Created Branch: ${newBranch.name}`);
    }

    // Seed Abu Dhabi Hub Branch
    const existingAbuDhabi = await db
      .select({ id: branches.id })
      .from(branches)
      .where(and(eq(branches.organization_id, orgId), eq(branches.name, "Abu Dhabi Hub")))
      .limit(1);

    if (existingAbuDhabi.length === 0) {
      const [adBranch] = await db
        .insert(branches)
        .values({
          organization_id: orgId,
          name: "Abu Dhabi Hub",
          timezone: "Asia/Dubai",
          is_active: true,
        })
        .returning();
      console.log(`✅ Created Branch: ${adBranch.name}`);
    }

    // 4. Seed Default Department
    const existingDept = await db
      .select({ id: departments.id })
      .from(departments)
      .where(eq(departments.organization_id, orgId))
      .limit(1);

    if (existingDept.length === 0) {
      const [newDept] = await db
        .insert(departments)
        .values({
          organization_id: orgId,
          branch_id: branchId,
          name: "Technology & Operations",
          is_active: true,
        })
        .returning();
      console.log(`✅ Created Department: ${newDept.name}`);
    }

    // 5. Seed Default Company Admin User
    const defaultAdminUsername = "admin";
    const existingUser = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, defaultAdminUsername))
      .limit(1);

    if (existingUser.length > 0) {
      console.log(`ℹ️ Company Admin (${defaultAdminUsername}) already exists.`);
    } else {
      const [newAdmin] = await db
        .insert(users)
        .values({
          organization_id: orgId,
          username: defaultAdminUsername,
          email: "admin@mphasis.com",
          password_hash: hashedPassword,
          role: "COMPANY_ADMIN",
          is_active: true,
        })
        .returning();

      console.log("✅ Seed completed successfully!");
      console.log(`👤 Company Administrator Account:`);
      console.log(`   • Organization: Mphasis Biometric Global (${orgId})`);
      console.log(`   • Username:     ${newAdmin.username}`);
      console.log(`   • Email:        ${newAdmin.email}`);
      console.log(`   • Password:     Admin@123`);
      console.log(`   • Role:         ${newAdmin.role}`);
    }

    process.exit(0);
  } catch (error) {
    console.error("❌ Database seeding failed:", error);
    process.exit(1);
  }
}

runSeed();
