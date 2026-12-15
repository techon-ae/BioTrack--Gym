import { and, eq } from "drizzle-orm";
import type { createDbConnection } from "./client";
import {
  users,
  members,
  gym_settings,
  whatsapp_settings,
  payment_methods,
  access_timezones,
  areas,
  doors,
  subscription_categories,
  subscription_plans,
  subscription_plan_doors,
  discounts,
  member_subscriptions,
  member_subscription_events,
  product_categories,
  suppliers,
  products,
  invoices,
  invoice_lines,
  stock_movements,
  payments,
} from "./schema";

type Db = ReturnType<typeof createDbConnection>;

const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * Gym demo rows for the demo company: settings, payment methods, access hours, doors, plans,
 * discounts, subscriptions with stop / activate / renew history, payments, products, a supplier
 * and opening stock, purchase and sale invoices. Runs once per company: skipped when the
 * company already has payment methods. Local testing only.
 */
export async function seedGymDemo(
  db: Db,
  ids: { orgId: string; branchId: string; johnId: string; sarahId: string }
) {
  const { orgId, branchId, johnId, sarahId } = ids;
  const [already] = await db
    .select({ id: payment_methods.id })
    .from(payment_methods)
    .where(eq(payment_methods.organization_id, orgId))
    .limit(1);
  if (already) {
    console.log("ℹ️ Gym demo data already there");
    return;
  }
  const [admin] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.organization_id, orgId), eq(users.username, "admin")))
    .limit(1);
  const by = admin?.id ?? null;
  const today = new Date().toISOString().slice(0, 10);

  await db.transaction(async (tx) => {
    // Settings
    await tx.insert(gym_settings).values({
      organization_id: orgId,
      currency: "AED",
      tax_rate: "5.00",
      tax_number: "100000000000003",
      receipt_footer: "Thank you for training with us.",
    });
    await tx.insert(whatsapp_settings).values({
      organization_id: orgId,
      // Off until the owner enters a gateway; the texts are the defaults.
      templates: {
        reminder: "Hello ~FullName~, your membership ~SubscriptionName~ ends on ~EndDate~. Please renew to keep training.",
        balance: "Hello ~FullName~, you have a balance of ~Balance~ on your membership ~SubscriptionName~. Please pay it at the front desk.",
        renewal: "Hello ~FullName~, your membership ~SubscriptionName~ ended on ~EndDate~. We would love to see you back: renew at the front desk.",
      },
    });

    // Payment methods
    const [cash, card] = await tx
      .insert(payment_methods)
      .values([
        { organization_id: orgId, name: "Cash", kind: "CASH", sort_order: 1 },
        { organization_id: orgId, name: "Card", kind: "CARD", sort_order: 2 },
        { organization_id: orgId, name: "Bank transfer", kind: "BANK_TRANSFER", sort_order: 3 },
      ])
      .returning();

    // Access hours and doors
    const everyDay = (from: string, to: string) => [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from, to }));
    const [opening, ladies] = await tx
      .insert(access_timezones)
      .values([
        { organization_id: orgId, name: "Opening hours", device_tz_no: 2, windows: everyDay("06:00", "23:00") },
        { organization_id: orgId, name: "Ladies hours", device_tz_no: 3, windows: everyDay("10:00", "14:00") },
      ])
      .returning();
    const [floor, ladiesZone] = await tx
      .insert(areas)
      .values([
        { organization_id: orgId, branch_id: branchId, name: "Main floor" },
        { organization_id: orgId, branch_id: branchId, name: "Ladies zone" },
      ])
      .returning();
    const [mainDoor] = await tx
      .insert(doors)
      .values([
        { organization_id: orgId, branch_id: branchId, name: "Main entrance", area_id: floor.id, anti_passback: "IN", access_timezone_id: opening.id },
        { organization_id: orgId, branch_id: branchId, name: "Ladies area", door_no: 2, area_id: ladiesZone.id, access_timezone_id: ladies.id },
      ])
      .returning();

    // Plans
    const [general, pt] = await tx
      .insert(subscription_categories)
      .values([
        { organization_id: orgId, name: "General membership" },
        { organization_id: orgId, name: "Personal training" },
      ])
      .returning();
    const [monthly, quarterly] = await tx
      .insert(subscription_plans)
      .values([
        { organization_id: orgId, category_id: general.id, name: "Monthly", duration_value: 1, duration_unit: "MONTH", price: "300.00", max_stop_days: 0, permitted_days: [0, 1, 2, 3, 4, 6], access_timezone_id: opening.id },
        { organization_id: orgId, category_id: general.id, name: "Quarterly", duration_value: 3, duration_unit: "MONTH", price: "800.00", max_stop_days: 14, access_timezone_id: opening.id },
        { organization_id: orgId, category_id: general.id, name: "Annual", duration_value: 1, duration_unit: "YEAR", price: "2800.00", max_stop_days: 30, access_timezone_id: opening.id },
        { organization_id: orgId, category_id: general.id, name: "10-visit pass", duration_value: 30, duration_unit: "DAY", price: "250.00", visit_limit: 10 },
        { organization_id: orgId, category_id: pt.id, name: "PT 8 sessions", duration_value: 1, duration_unit: "MONTH", price: "1200.00", visit_limit: 8 },
      ])
      .returning();
    await tx.insert(subscription_plan_doors).values({ organization_id: orgId, plan_id: monthly.id, door_id: mainDoor.id });

    // Discounts
    const [welcome] = await tx
      .insert(discounts)
      .values([
        { organization_id: orgId, name: "Welcome 10%", code: "WELCOME10", type: "PERCENT", value: "10.00", applies_to: "SUBSCRIPTION" },
        { organization_id: orgId, name: "Seasonal offer", type: "AMOUNT", value: "50.00", valid_from: today, valid_until: addDays(today, 30) },
      ])
      .returning();

    // John: Quarterly with the welcome discount, stopped for 7 days and activated again.
    const johnStart = addDays(today, -40);
    const johnFirstEnd = addDays(johnStart, 90);
    const johnEnd = addDays(johnFirstEnd, 7);
    const [johnSub] = await tx
      .insert(member_subscriptions)
      .values({
        organization_id: orgId,
        member_id: johnId,
        plan_id: quarterly.id,
        branch_id: branchId,
        plan_name: quarterly.name,
        invoice_number: "MS-000001",
        trainer_user_id: by,
        start_date: johnStart,
        end_date: johnEnd,
        status: "ACTIVE",
        price: "800.00",
        discount_id: welcome.id,
        discount_amount: "80.00",
        total_amount: "720.00",
        stop_days_used: 7,
        max_stop_days: 14,
        created_by_user_id: by,
        // Sold on its start day, so the "sold in the dates" reports have a history.
        created_at: new Date(`${johnStart}T09:00:00Z`),
      })
      .returning();
    await tx.insert(member_subscription_events).values([
      { organization_id: orgId, subscription_id: johnSub.id, event: "CREATED", event_date: johnStart, new_end_date: johnFirstEnd, user_id: by },
      { organization_id: orgId, subscription_id: johnSub.id, event: "STOPPED", event_date: addDays(johnStart, 20), old_end_date: johnFirstEnd, new_end_date: johnFirstEnd, reason: "Travelling", user_id: by },
      { organization_id: orgId, subscription_id: johnSub.id, event: "ACTIVATED", event_date: addDays(johnStart, 27), old_end_date: johnFirstEnd, new_end_date: johnEnd, reason: "Back after 7 days", user_id: by },
    ]);

    // Sarah: Monthly that ended, then renewed.
    const sarahOldStart = addDays(today, -35);
    const sarahOldEnd = addDays(sarahOldStart, 29);
    const sarahNewStart = addDays(sarahOldEnd, 1);
    const sarahNewEnd = addDays(sarahNewStart, 29);
    const [sarahOld] = await tx
      .insert(member_subscriptions)
      .values({
        organization_id: orgId, member_id: sarahId, plan_id: monthly.id, branch_id: branchId, plan_name: monthly.name, invoice_number: "MS-000002",
        start_date: sarahOldStart, end_date: sarahOldEnd, status: "EXPIRED", price: "300.00", total_amount: "300.00", created_by_user_id: by,
        created_at: new Date(`${sarahOldStart}T09:00:00Z`),
      })
      .returning();
    const [sarahNew] = await tx
      .insert(member_subscriptions)
      .values({
        organization_id: orgId, member_id: sarahId, plan_id: monthly.id, branch_id: branchId, plan_name: monthly.name, invoice_number: "MS-000003",
        start_date: sarahNewStart, end_date: sarahNewEnd, status: "ACTIVE", price: "300.00", total_amount: "300.00",
        renewed_from_id: sarahOld.id, created_by_user_id: by,
        created_at: new Date(`${sarahNewStart}T09:00:00Z`),
      })
      .returning();
    await tx.insert(member_subscription_events).values([
      { organization_id: orgId, subscription_id: sarahOld.id, event: "CREATED", event_date: sarahOldStart, new_end_date: sarahOldEnd, user_id: by },
      { organization_id: orgId, subscription_id: sarahOld.id, event: "EXPIRED", event_date: addDays(sarahOldEnd, 1), old_end_date: sarahOldEnd },
      { organization_id: orgId, subscription_id: sarahNew.id, event: "RENEWED", event_date: sarahNewStart, new_end_date: sarahNewEnd, reason: "Renewed at the front desk", user_id: by },
    ]);

    await tx.insert(payments).values([
      { organization_id: orgId, branch_id: branchId, member_id: johnId, subscription_id: johnSub.id, payment_method_id: card.id, amount: "720.00", paid_at: new Date(`${johnStart}T10:00:00Z`), reference: "CARD-4421", received_by_user_id: by },
      { organization_id: orgId, branch_id: branchId, member_id: sarahId, subscription_id: sarahOld.id, payment_method_id: cash.id, amount: "300.00", paid_at: new Date(`${sarahOldStart}T09:30:00Z`), received_by_user_id: by },
      { organization_id: orgId, branch_id: branchId, member_id: sarahId, subscription_id: sarahNew.id, payment_method_id: cash.id, amount: "150.00", paid_at: new Date(`${sarahNewStart}T09:30:00Z`), notes: "Half now, half next week", received_by_user_id: by },
    ]);

    // Shop: categories, supplier, products
    const [supplements, drinks, accessories] = await tx
      .insert(product_categories)
      .values([
        { organization_id: orgId, name: "Supplements" },
        { organization_id: orgId, name: "Drinks" },
        { organization_id: orgId, name: "Accessories" },
      ])
      .returning();
    const [supplier] = await tx
      .insert(suppliers)
      .values({ organization_id: orgId, name: "FitSupply Trading", contact_name: "Omar", phone: "+971500000001", email: "orders@fitsupply.example" })
      .returning();
    const [whey, water, energy, towel] = await tx
      .insert(products)
      .values([
        { organization_id: orgId, category_id: supplements.id, sku: "SUP-001", name: "Whey protein 2 kg", sale_price: "250.00", cost_price: "170.00", tax_rate: "5.00", reorder_level: "5" },
        { organization_id: orgId, category_id: drinks.id, sku: "DRK-001", barcode: "6291000000011", name: "Water 500 ml", sale_price: "3.00", cost_price: "1.00", tax_rate: "5.00", reorder_level: "48" },
        { organization_id: orgId, category_id: drinks.id, sku: "DRK-002", barcode: "6291000000028", name: "Energy drink", sale_price: "12.00", cost_price: "6.50", tax_rate: "5.00", reorder_level: "24" },
        { organization_id: orgId, category_id: accessories.id, sku: "ACC-001", name: "Gym towel", sale_price: "35.00", cost_price: "15.00", tax_rate: "5.00" },
      ])
      .returning();

    // Invoice with lines; product lines also move stock (+ in, - out).
    type Line = { product: typeof whey; qty: number; price: number };
    const invoice = async (
      kind: "OPENING_STOCK" | "PURCHASE" | "SALE",
      number: string,
      date: string,
      lines: Line[],
      extra: { member_id?: string; supplier_id?: string; supplier_ref?: string } = {}
    ) => {
      const taxed = kind !== "OPENING_STOCK";
      const rows = lines.map((l, i) => {
        const net = l.qty * l.price;
        const tax = taxed ? Math.round(net * 5) / 100 : 0;
        return { l, i, net, tax };
      });
      const subtotal = rows.reduce((s, r) => s + r.net, 0);
      const tax = rows.reduce((s, r) => s + r.tax, 0);
      const [inv] = await tx
        .insert(invoices)
        .values({
          organization_id: orgId, branch_id: branchId, kind, number, status: "POSTED", invoice_date: date,
          subtotal: subtotal.toFixed(2), tax_amount: tax.toFixed(2), total: (subtotal + tax).toFixed(2),
          posted_at: new Date(`${date}T12:00:00Z`), created_by_user_id: by, ...extra,
        })
        .returning();
      const saved = await tx
        .insert(invoice_lines)
        .values(
          rows.map((r) => ({
            organization_id: orgId, invoice_id: inv.id, line_no: r.i + 1, product_id: r.l.product.id,
            description: r.l.product.name, quantity: String(r.l.qty), unit_price: r.l.price.toFixed(2),
            tax_rate: taxed ? "5.00" : "0", tax_amount: r.tax.toFixed(2), line_total: (r.net + r.tax).toFixed(2),
          }))
        )
        .returning();
      const sign = kind === "SALE" ? -1 : 1;
      await tx.insert(stock_movements).values(
        saved.map((line, i) => ({
          organization_id: orgId, branch_id: branchId, product_id: rows[i].l.product.id,
          kind: kind === "OPENING_STOCK" ? ("OPENING" as const) : kind,
          quantity: String(sign * rows[i].l.qty), unit_cost: kind === "SALE" ? rows[i].l.product.cost_price : rows[i].l.price.toFixed(2),
          invoice_line_id: line.id, moved_at: new Date(`${date}T12:00:00Z`), user_id: by,
        }))
      );
      return { inv, total: subtotal + tax };
    };

    await invoice("OPENING_STOCK", "OB-000001", addDays(today, -60), [
      { product: whey, qty: 10, price: 170 },
      { product: water, qty: 96, price: 1 },
      { product: energy, qty: 48, price: 6.5 },
      { product: towel, qty: 20, price: 15 },
    ]);
    await invoice("PURCHASE", "PUR-000001", addDays(today, -20), [
      { product: whey, qty: 6, price: 170 },
      { product: water, qty: 48, price: 1 },
    ], { supplier_id: supplier.id, supplier_ref: "FS-2291" });
    const sale = await invoice("SALE", "INV-000001", addDays(today, -3), [
      { product: whey, qty: 1, price: 250 },
      { product: water, qty: 2, price: 3 },
    ], { member_id: johnId });
    await tx.insert(payments).values({
      organization_id: orgId, branch_id: branchId, member_id: johnId, invoice_id: sale.inv.id, payment_method_id: cash.id,
      amount: sale.total.toFixed(2), paid_at: new Date(`${addDays(today, -3)}T18:00:00Z`), received_by_user_id: by,
    });

    // Gym fields on the demo members.
    await tx
      .update(members)
      .set({ mobile: "0500000001", nationality: "Indian", city: "Abu Dhabi", emergency_contact_name: "Jane Doe", emergency_contact_phone: "+971500000002", blood_group: "O+", height_cm: "178.0", weight_kg: "82.5" })
      .where(eq(members.id, johnId));
    await tx
      .update(members)
      .set({ mobile: "0500000002", city: "Abu Dhabi", preferred_language: "ar", referred_by_member_id: johnId })
      .where(eq(members.id, sarahId));
  });
  console.log("✅ Gym demo data: plans, subscriptions, payments, doors, products, stock and invoices");
}
