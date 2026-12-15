import type React from "react";
import { CalendarDays, FileText, Fingerprint, Package, Receipt, TrendingUp, Wallet } from "@biometric/ui";
import type { ReportGroup, ReportKind } from "@biometric/shared";

export type ReportIcon = React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

/** One icon and one tint per group, so the groups are told apart at a glance. */
export const GROUP_STYLE: Record<ReportGroup, { icon: ReportIcon; tint: string }> = {
  accounts: { icon: Wallet, tint: "bg-emerald-50 text-emerald-600" },
  punches: { icon: Fingerprint, tint: "bg-violet-50 text-violet-600" },
  inventory: { icon: Package, tint: "bg-amber-50 text-amber-600" },
};

/** An icon for every report, picked for what it shows. */
export const REPORT_ICON: Record<ReportKind, ReportIcon> = {
  daily: CalendarDays,
  billing: FileText,
  person_balance: Wallet,
  transaction: Receipt,
  product_sales: TrendingUp,
  sales: Receipt,
};
