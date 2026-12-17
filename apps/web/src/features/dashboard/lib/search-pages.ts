import type { ModuleKey } from "@biometric/shared";

export interface SearchPage {
  /** Address to open. */
  to: string;
  title: string;
  /** Other words people may type for it. */
  keywords: string;
  /** Needs read on one of these. Empty: open to everyone with the search box. */
  modules: ModuleKey[];
  companyAdminOnly?: boolean;
}

/** Every page the top-bar search can open. */
export const SEARCH_PAGES: SearchPage[] = [
  { to: "dashboard", title: "Dashboard", keywords: "home overview today", modules: [] },
  { to: "front-desk", title: "Front desk", keywords: "quick check member lookup check in renew owing expired due hold release", modules: ["memberships"] },
  { to: "punches", title: "Check-in Log", keywords: "punches check in clock log visits entrance manual", modules: ["punches"] },
  { to: "live-monitor", title: "Live Monitor", keywords: "reception screen who came in latest visitor", modules: ["punches"] },
  { to: "day-passes", title: "Single entries", keywords: "single time entry one visit walk-in drop-in", modules: ["pos"] },
  { to: "payments", title: "Payments", keywords: "money received receipt cash card totals", modules: ["payments"] },
  { to: "memberships", title: "Memberships", keywords: "subscription renew freeze stop invoice expiry", modules: ["memberships"] },
  { to: "plans", title: "Plans", keywords: "subscription plan price package", modules: ["subscription_plans"] },
  { to: "plan-groups", title: "Plan groups", keywords: "subscription category", modules: ["subscription_plans"] },
  { to: "trainers", title: "Trainers", keywords: "coach pt personal trainer", modules: ["trainers"] },
  { to: "payment-methods", title: "Payment methods", keywords: "cash card transfer", modules: ["payment_methods"] },
  { to: "discounts", title: "Discounts", keywords: "discount code offer", modules: ["discounts"] },
  { to: "doors", title: "Doors", keywords: "door gate entrance anti-passback open", modules: ["doors"] },
  { to: "areas", title: "Areas", keywords: "zone floor pool room", modules: ["areas"] },
  { to: "timezones", title: "Access hours", keywords: "time zone hours schedule access", modules: ["timezones"] },
  { to: "products", title: "Products", keywords: "shop stock sku barcode inventory", modules: ["products"] },
  { to: "product-groups", title: "Product groups", keywords: "shop category inventory", modules: ["products"] },
  { to: "suppliers", title: "Suppliers", keywords: "vendor purchase", modules: ["suppliers"] },
  { to: "stock-invoices", title: "Purchases and opening stock", keywords: "purchase invoice stock supplier inventory", modules: ["stock_invoices"] },
  { to: "pos", title: "Point of sale", keywords: "sell shop cart checkout scan barcode receipt", modules: ["pos"] },
  { to: "invoices", title: "Sales invoices", keywords: "sale receipt shop owing cancel", modules: ["invoices"] },
  { to: "reports", title: "Reports", keywords: "export excel csv pdf punch log", modules: ["reports"] },
  { to: "members", title: "Members", keywords: "staff people workforce register user id", modules: ["members"] },
  { to: "groups", title: "Member Groups", keywords: "team", modules: ["member_groups"] },
  { to: "devices", title: "Devices", keywords: "machine terminal zkteco timmy biometric", modules: ["devices"] },
  { to: "branches", title: "Branches", keywords: "office site location", modules: ["branches"] },
  { to: "departments", title: "Departments", keywords: "team section", modules: ["departments"] },
  { to: "designations", title: "Designations", keywords: "job title position", modules: ["designations"] },
  { to: "users", title: "Accounts", keywords: "login password user access settings", modules: ["users"] },
  { to: "audit", title: "Activity log", keywords: "audit history", modules: ["audit_logs"] },
  { to: "company", title: "Company profile", keywords: "name address logo phone email website", modules: [], companyAdminOnly: true },
  { to: "system-settings", title: "System settings", keywords: "tax trn vat decimal smtp email member rules freezing mobile unique devices restart", modules: [], companyAdminOnly: true },
  { to: "whatsapp", title: "WhatsApp", keywords: "whatsapp reminders messages templates daily report manager", modules: [], companyAdminOnly: true },
  { to: "profile", title: "My profile", keywords: "change password two-step sign-in account security", modules: [] },
  { to: "display", title: "Display settings", keywords: "time format 12 24 hour", modules: [] },
];

/** Pages whose list is narrowed by the page search, so "Filter this page" is offered there. */
export const FILTERABLE_PAGES = new Set(["members", "branches", "departments", "designations", "groups", "devices", "users", "reports"]);

/** Pages matching every word typed, title matches first. */
export function matchPages(pages: readonly SearchPage[], query: string, limit = 5): SearchPage[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const hit = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  const inTitle = pages.filter((p) => hit(p.title));
  const inWords = pages.filter((p) => !inTitle.includes(p) && hit(`${p.title} ${p.keywords}`));
  return [...inTitle, ...inWords].slice(0, limit);
}
