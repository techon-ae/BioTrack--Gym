/**
 * Title and one-line description for every page in the portal, written for the person
 * using it (what they can do here), not for how the system is built.
 */
export interface PageCopy {
  title: string;
  description: string;
}

interface PageCopyContext {
  /** Plain Member login: pages are about their own records. */
  memberPortal: boolean;
  /** May see everyone's punches (otherwise only their own). */
  canReadPunches: boolean;
  isManager: boolean;
  /** "all branches" or the branch picked in the header. */
  branchLabel: string;
}

/** Same label as the sidebar, so the menu item and the page title always match. */
export function punchesLabel({ canReadPunches, isManager }: Pick<PageCopyContext, "canReadPunches" | "isManager">) {
  if (!canReadPunches) return "My Check-ins";
  return isManager ? "Team Check-ins" : "Check-in Log";
}

export function pageCopy(tab: string, ctx: PageCopyContext): PageCopy {
  switch (tab) {
    case "punches":
      return {
        title: punchesLabel(ctx),
        description: ctx.canReadPunches
          ? "Every clock-in and clock-out from your devices, newest first."
          : "Your own clock-ins and clock-outs, newest first.",
      };
    case "live-monitor":
      return { title: "Live Monitor", description: "The member who just checked in, with what they owe and their memberships." };
    case "branches":
      return {
        title: "Branches",
        description: "Your company's locations. Each new branch gets its own Branch Admin login.",
      };
    case "departments":
      return { title: "Departments", description: "Teams inside each branch and who leads them." };
    case "front-desk":
      return { title: "Front desk", description: "Look a member up, see their plan and balance, check them in, renew or take a payment." };
    case "memberships":
      return { title: "Memberships", description: "Sold memberships, what is owed and what ends soon." };
    case "day-passes":
      return { title: "Single entries", description: "Single-time entries sold at the desk, with the money collected." };
    case "payments":
      return { title: "Payments", description: "Money received, with totals per payment method." };
    case "plans":
      return { title: "Plans", description: "Subscription plans with their length, price and permitted days." };
    case "plan-groups":
      return { title: "Plan groups", description: "Groups that sort the subscription plans." };
    case "trainers":
      return { title: "Trainers", description: "The coaches you name on memberships. They need no login." };
    case "payment-methods":
      return { title: "Payment methods", description: "Ways members can pay." };
    case "discounts":
      return { title: "Discounts", description: "Discounts and codes for memberships and sales." };
    case "doors":
      return { title: "Doors", description: "Doors with their device, area and anti-passback side." };
    case "areas":
      return { title: "Areas", description: "Zones inside a branch that group doors and devices." };
    case "timezones":
      return { title: "Access hours", description: "The hours members are allowed in, sent to the devices." };
    case "products":
      return { title: "Products", description: "Shop items with price, stock on hand and minimum stock." };
    case "product-groups":
      return { title: "Product groups", description: "Groups that sort the shop items." };
    case "suppliers":
      return { title: "Suppliers", description: "Companies the gym buys stock from." };
    case "stock-invoices":
      return { title: "Purchases and opening stock", description: "Invoices that add stock to a branch." };
    case "pos":
      return { title: "Point of sale", description: "Sell shop items at the counter and print the receipt." };
    case "invoices":
      return { title: "Sales invoices", description: "Shop sales, what is owed and receipts." };
    case "designations":
      return { title: "Designations", description: "Job titles, and the branches and departments that use them." };
    case "members":
      return {
        title: ctx.isManager ? "My Team" : "Members",
        description: "Everyone you register. Add, transfer or end them here.",
      };
    case "groups":
      return {
        title: "Member Groups",
        description: "Named lists of people from any department.",
      };
    case "devices":
      return { title: "Devices", description: "Your biometric terminals, where they are and whether they are online." };
    case "reports":
      return {
        title: "Reports",
        description: "Worked out from what is already saved. Download any report as PDF, Excel or CSV.",
      };
    case "settings":
      return { title: "Settings", description: "Accounts, roles and company details in one place." };
    case "users":
      return { title: "Accounts", description: "Create logins, give roles and choose whose data each person can see." };
    case "permissions":
      return { title: "Roles and permissions", description: "Decide what each role can do. Add your own roles." };
    case "audit":
      return { title: "Activity log", description: "Who signed in or changed something, and when." };
    case "profile":
      return { title: "My profile", description: "Your password and two-step sign-in." };
    case "system-settings":
      return { title: "System settings", description: "Company and tax details, email, member rules and device options." };
    case "whatsapp":
      return { title: "WhatsApp", description: "Connection, reminders and the messages members receive." };
    case "company":
      return { title: "Company", description: "Name, contact details and logo of your company." };
    case "display":
      return { title: "Display", description: "How times are shown to you: 12-hour or 24-hour." };
    default:
      return ctx.memberPortal
        ? { title: "My Dashboard", description: "Your punches at a glance." }
        : { title: "Dashboard", description: `Today's check-ins for ${ctx.branchLabel}.` };
  }
}
