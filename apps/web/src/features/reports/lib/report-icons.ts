import type React from "react";
import { CalendarDays, FileText, Fingerprint, IdCard, Package, Receipt, Ticket, TrendingUp, UserCheck, UserMinus, UserPlus, Users, Wallet } from "@biometric/ui";
import type { ReportGroup, ReportKind } from "@biometric/shared";

export type ReportIcon = React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

/** One icon per group, all in the same plain grey. */
export const GROUP_STYLE: Record<ReportGroup, { icon: ReportIcon; tint: string }> = {
  accounts: { icon: Wallet, tint: "bg-slate-100 text-slate-600" },
  memberships: { icon: IdCard, tint: "bg-slate-100 text-slate-600" },
  punches: { icon: Fingerprint, tint: "bg-slate-100 text-slate-600" },
  inventory: { icon: Package, tint: "bg-slate-100 text-slate-600" },
};

/** An icon for every report, picked for what it shows. */
export const REPORT_ICON: Record<ReportKind, ReportIcon> = {
  daily: CalendarDays,
  billing: FileText,
  person_balance: Wallet,
  active_subscriptions: UserCheck,
  new_subscriptions: IdCard,
  expired_subscriptions: CalendarDays,
  new_clients: UserPlus,
  old_renewing_clients: Users,
  new_renewing_clients: Users,
  non_renewing_clients: UserMinus,
  trainer_sessions: TrendingUp,
  transaction: Receipt,
  product_sales: TrendingUp,
  sales: Receipt,
  day_passes: Ticket,
  collections: Wallet,
  outstanding_dues: Receipt,
  member_list: Users,
  absent_members: UserMinus,
  stock_on_hand: Package,
};
