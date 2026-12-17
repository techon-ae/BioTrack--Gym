import { useNow } from "@/lib/useNow";
import React from "react";
import {
  Fingerprint,
  ScanFace,
  CreditCard,
  KeyRound,
  ArrowRight,
  ArrowDownLeft,
  ArrowUpRight,
  UserPlus,
  ReceiptText,
  Wallet,
  ShoppingCart,
  Tv,
} from "lucide-react";
import { Button, EmptyState, Avatar } from "@biometric/ui";
import type { CanFn } from "../../auth/lib/permissions";
import { SetupChecklist } from "./SetupChecklist";
import { GymDashboardView } from "./GymDashboardView";
import { tr } from "@/i18n";
import { useUiStore } from "@/stores/useUiStore";

export interface LivePunchItem {
  id: string;
  memberName: string;
  memberCode: string;
  department: string;
  branchName: string;
  device: string;
  mode: "FINGERPRINT" | "FACE" | "CARD" | "PASSWORD" | "OTHER";
  /** IN / OUT when the terminal says which; PUNCH when it does not (many terminals never do). */
  type: "IN" | "OUT" | "PUNCH";
  time: string;
}

interface OverviewViewProps {
  branchLabel: string;
  /** The branch picked in the sidebar, or null for all of them. */
  branchId: string | null;
  userName?: string;
  punches: LivePunchItem[];
  onViewAllPunches: () => void;
  /** Shows the "View all" link to the punch log. */
  canViewPunches?: boolean;
  can: CanFn;
  /** Opens a page by its tab id. */
  onNavigate: (tab: string) => void;
}

const MODE_META = {
  FACE: { icon: ScanFace, label: "Face" },
  FINGERPRINT: { icon: Fingerprint, label: "Fingerprint" },
  CARD: { icon: CreditCard, label: "Card" },
  PASSWORD: { icon: KeyRound, label: "Password" },
  OTHER: { icon: Fingerprint, label: "Other" },
} as const;

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className = "", ...rest }) => (
  <div className={`rounded-3xl ${className}`} {...rest} />
);

export const OverviewView: React.FC<OverviewViewProps> = ({
  branchLabel,
  branchId,
  userName,
  punches,
  onViewAllPunches,
  canViewPunches = true,
  can,
  onNavigate,
}) => {
  useNow(10_000);
  const setPendingAction = useUiStore((st) => st.setPendingAction);
  const go = (tab: string, action?: string) => {
    if (action) setPendingAction(action);
    onNavigate(tab);
  };
  const quick = [
    can("members", "create") && { icon: UserPlus, label: "Register member", run: () => go("members", "register-member") },
    can("memberships", "create") && { icon: ReceiptText, label: "Sell membership", run: () => go("memberships", "sell-membership") },
    can("payments", "create") && { icon: Wallet, label: "Add payment", run: () => go("payments", "add-payment") },
    can("pos", "create") && { icon: ShoppingCart, label: "Open POS", run: () => go("pos") },
    can("punches", "read") && { icon: Tv, label: "Live monitor", run: () => go("live-monitor") },
  ].filter(Boolean) as { icon: React.ElementType; label: string; run: () => void }[];

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div>
        <h2 className="text-xl font-semibold text-slate-900">
          {tr(greeting())}
          {userName ? `, ${userName}` : ""}
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          {tr("Here is how the gym is doing for") + " "}<span className="font-medium text-slate-700">{branchLabel}</span>.
        </p>
      </div>

      {quick.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {quick.map(({ icon: Icon, label, run }, i) => (
            <Button key={label} variant={i === 0 ? "primary" : "outline"} size="sm" className="gap-1.5" onClick={run}>
              <Icon className="w-4 h-4" />
              {tr(label)}
            </Button>
          ))}
        </div>
      )}

      <SetupChecklist can={can} onNavigate={onNavigate} />

      <GymDashboardView branchId={branchId} can={can} onNavigate={onNavigate} />

      <div>
        {/* Live activity */}
        <Card className="overflow-hidden border border-white bg-white shadow-card">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <h3 className="font-semibold text-slate-900 text-sm">{tr("Live activity")}</h3>
            </div>
            {canViewPunches && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onViewAllPunches}
                className="text-xs text-blue-600 hover:text-blue-700 flex items-center gap-1"
              >
                {tr("View all") + " "}<ArrowRight className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>

          {punches.length === 0 ? (
            <EmptyState
              icon={Fingerprint}
              title={tr("No punches yet today")}
              description={tr("Punches appear here as soon as members clock in on a device.")}
              className="py-14"
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {punches.slice(0, 6).map((punch) => {
                const mode = MODE_META[punch.mode];
                const ModeIcon = mode.icon;
                const isIn = punch.type === "IN";
                const isOut = punch.type === "OUT";
                return (
                  <li
                    key={punch.id}
                    className="px-5 py-3 flex items-center gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <Avatar name={punch.memberName} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {punch.memberName}
                        <span className="ms-2 text-xs font-normal text-slate-400">
                          {punch.memberCode}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {punch.department} · {punch.branchName}
                      </p>
                    </div>
                    <span
                      className="hidden sm:flex items-center gap-1 text-xs text-slate-500 shrink-0"
                      title={tr(mode.label)}
                    >
                      <ModeIcon className="w-4 h-4 text-slate-400" />
                      {tr(mode.label)}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full shrink-0 ${
                        isIn
                          ? "bg-emerald-50 text-emerald-700"
                          : isOut
                            ? "bg-amber-50 text-amber-700"
                            : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {isIn && <ArrowDownLeft className="w-3 h-3" />}
                      {isOut && <ArrowUpRight className="w-3 h-3" />}
                      {isIn ? tr("In") : isOut ? tr("Out") : tr("Punch")}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums w-20 text-end shrink-0">
                      {punch.time}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

      </div>

    </div>
  );
};
