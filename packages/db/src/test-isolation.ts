import { createDbConnection, type Database } from "./client";
import { organizations, members, branches, departments, type Member } from "./schema";
import { withTenant } from "./tenant";
import { eq } from "drizzle-orm";

async function runTenantIsolationTest() {
  console.log("🧪 Starting Multi-Tenant RLS Isolation Test on Live PostgreSQL...");

  // Setup connection: as owner/superuser to provision seed data
  const ownerDb = createDbConnection(
    "postgresql://postgres:password123@localhost:5432/biometric?schema=public"
  );

  // App connection: as 'app' role (NOBYPASSRLS), matching production runtime
  const appDb = createDbConnection(
    "postgresql://app:app_password_123@localhost:5432/biometric?schema=public"
  );

  try {
    // 1. Provision Company A and Company B
    const [compA] = await ownerDb
      .insert(organizations)
      .values({
        name: "Acme Corp (Company A)",
        slug: "acme-" + Date.now(),
        status: "ACTIVE",
        default_timezone: "Asia/Kolkata",
      })
      .returning();

    const [compB] = await ownerDb
      .insert(organizations)
      .values({
        name: "Globex Inc (Company B)",
        slug: "globex-" + Date.now(),
        status: "ACTIVE",
        default_timezone: "Asia/Kolkata",
      })
      .returning();

    // 2. Create Branches
    const [branchA] = await ownerDb
      .insert(branches)
      .values({
        organization_id: compA.id,
        name: "Acme HQ",
        timezone: "Asia/Kolkata",
      })
      .returning();

    const [branchB] = await ownerDb
      .insert(branches)
      .values({
        organization_id: compB.id,
        name: "Globex HQ",
        timezone: "Asia/Kolkata",
      })
      .returning();

    // 3. Create Departments
    const [deptA] = await ownerDb
      .insert(departments)
      .values({
        organization_id: compA.id,
        branch_id: branchA.id,
        name: "Engineering A",
      })
      .returning();

    const [deptB] = await ownerDb
      .insert(departments)
      .values({
        organization_id: compB.id,
        branch_id: branchB.id,
        name: "Engineering B",
      })
      .returning();

    // 4. Create Member in Company A and Member in Company B
    const [_empA] = await ownerDb
      .insert(members)
      .values({
        organization_id: compA.id,
        member_code: "EMP-A-01",
        device_pin: "9001",
        first_name: "Alice",
        branch_id: branchA.id,
        department_id: deptA.id,
      })
      .returning();

    const [empB] = await ownerDb
      .insert(members)
      .values({
        organization_id: compB.id,
        member_code: "EMP-B-01",
        device_pin: "9002",
        first_name: "Bob",
        branch_id: branchB.id,
        department_id: deptB.id,
      })
      .returning();

    console.log(`✅ Provisioned Company A: ${compA.name} (${compA.id}) with Alice`);
    console.log(`✅ Provisioned Company B: ${compB.name} (${compB.id}) with Bob`);

    // 5. Test Tenant Isolation for Company A using withTenant through 'app' role
    console.log("\n🔒 Testing withTenant context for Company A (via 'app' role)...");
    await withTenant(appDb, compA.id, async (tx: Database) => {
      const visibleMembers: Member[] = await tx.select().from(members);
      console.log(`   Found ${visibleMembers.length} visible member(s) in Company A's context:`);
      for (const e of visibleMembers) {
        console.log(`   • ${e.first_name} (${e.member_code}, org: ${e.organization_id})`);
      }

      const hasCompanyB = visibleMembers.some((e: Member) => e.organization_id === compB.id);
      if (hasCompanyB) {
        throw new Error("❌ CRITICAL SECURITY FAILURE: Company A can see Company B's members!");
      }
      console.log("   ✅ Company A only sees its own members.");

      // Try reading Bob (Company B) specifically
      const queryBob = await tx
        .select()
        .from(members)
        .where(eq(members.id, empB.id));

      if (queryBob.length > 0) {
        throw new Error("❌ CRITICAL SECURITY FAILURE: Direct query for Company B's member succeeded!");
      }
      console.log("   ✅ Direct query for Bob (Company B) returned 0 rows (Invisibility Cloak confirmed).");

      // Try inserting into Company B while in Company A's context (Must Fail RLS)
      try {
        await tx.insert(members).values({
          organization_id: compB.id, // Malicious insert into Company B
          member_code: "HACK-01",
          device_pin: "9999",
          first_name: "Intruder",
          branch_id: branchB.id,
          department_id: deptB.id,
        });
        throw new Error("❌ CRITICAL SECURITY FAILURE: Cross-tenant insert was not blocked by RLS!");
      } catch (err: any) {
        if (err.message && err.message.includes("CRITICAL SECURITY FAILURE")) {
          throw err;
        }
        console.log("   ✅ Cross-tenant insert blocked by PostgreSQL RLS with policy check error.");
      }
    });

    // 6. Test Tenant Isolation for Company B using withTenant through 'app' role
    console.log("\n🔒 Testing withTenant context for Company B (via 'app' role)...");
    await withTenant(appDb, compB.id, async (tx: Database) => {
      const visibleMembers: Member[] = await tx.select().from(members);
      const hasCompanyA = visibleMembers.some((e: Member) => e.organization_id === compA.id);
      if (hasCompanyA) {
        throw new Error("❌ CRITICAL SECURITY FAILURE: Company B can see Company A's members!");
      }
      console.log(`   ✅ Company B sees ${visibleMembers.length} member(s) — Alice (Company A) is 100% invisible.`);
    });

    console.log("\n🎉 ALL MULTI-TENANT ROW-LEVEL SECURITY TESTS PASSED PERFECTLY!");
    process.exit(0);
  } catch (error) {
    console.error("❌ Test failed:", error);
    process.exit(1);
  }
}

runTenantIsolationTest();
