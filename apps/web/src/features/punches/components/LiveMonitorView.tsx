import React, { useEffect, useRef, useState } from "react";
import { Cpu, DoorOpen, Maximize2, Minimize2, Phone, UserRound } from "lucide-react";
import { Badge, Button, EmptyState, Skeleton, cn, formatInstantDateTime, formatInstantTime } from "@biometric/ui";
import { permittedDaysText, SUBSCRIPTION_STATUS_LABEL, type SubscriptionStatus } from "@biometric/shared";
import { tr } from "@/i18n";
import type { Visitor, VisitorMembership } from "../services/punches.service";

interface LiveMonitorViewProps {
  visitors: Visitor[];
  isLoading: boolean;
}

const STATUS_VARIANT: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  ACTIVE: "success",
  PENDING: "neutral",
  STOPPED: "warning",
  EXPIRED: "danger",
};

const Fact: React.FC<{ icon: React.ElementType; children: React.ReactNode }> = ({ icon: Icon, children }) => (
  <span className="inline-flex items-center gap-1.5 text-[15px] text-ink-2">
    <Icon className="h-4 w-4 text-ink-3" />
    {children}
  </span>
);

const MembershipLine: React.FC<{ m: VisitorMembership }> = ({ m }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-panel px-4 py-3">
    <div>
      <div className="text-lg font-semibold text-ink">{m.planName}</div>
      <div className="text-[13px] text-ink-3">
        {m.startDate} → {m.endDate} · {permittedDaysText(m.permittedDays)}
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-3 text-right">
      <span className="text-[13px] text-ink-2">
        {m.visitLimit == null ? tr("{n} visits", { n: m.visitsUsed }) : tr("{visitsUsed} of {visitLimit}", { visitsUsed: m.visitsUsed, visitLimit: m.visitLimit })}
      </span>
      {m.daysLeft != null && <span className="text-[13px] font-medium text-ink">{tr("{n} days left", { n: m.daysLeft })}</span>}
      <Badge variant={STATUS_VARIANT[m.status] ?? "neutral"}>{tr(SUBSCRIPTION_STATUS_LABEL[m.status as SubscriptionStatus] ?? m.status)}</Badge>
    </div>
  </div>
);

/** Reception screen: the latest visitor, big, with what they owe and their memberships. */
export const LiveMonitorView: React.FC<LiveMonitorViewProps> = ({ visitors, isLoading }) => {
  const frame = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === frame.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void frame.current?.requestFullscreen?.();
  };

  const [latest, ...earlier] = visitors;
  const owes = latest ? Number(latest.balance) > 0 : false;

  return (
    <div ref={frame} className={cn("space-y-5", full && "min-h-screen overflow-auto bg-surface p-8")}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] text-ink-2">{tr("Shows the latest member to check in, live.")}</span>
        <Button variant="outline" size="sm" onClick={toggle}>
          {full ? <Minimize2 className="me-1 h-4 w-4" /> : <Maximize2 className="me-1 h-4 w-4" />}
          {full ? tr("Exit full screen") : tr("Full screen")}
        </Button>
      </div>

      {isLoading ? (
        <Skeleton className="h-72 w-full" />
      ) : !latest ? (
        <EmptyState title={tr("Nobody has checked in yet")} description={tr("The next member to scan at a machine appears here.")} />
      ) : (
        <div className="space-y-4">
          <div
            className={cn(
              "rounded-xl border-2 px-6 py-3 text-xl font-semibold",
              latest.verdict.allowed ? "border-ok-border bg-ok-soft text-ok" : "border-bad-border bg-bad-soft text-bad"
            )}
            role="status"
          >
            {latest.verdict.allowed ? tr("Welcome. Membership is valid today.") : tr(latest.verdict.reason ?? "Not allowed")}
          </div>

          <div className="grid gap-5 lg:grid-cols-[1fr_auto]">
            <div className="space-y-4 rounded-xl border border-line bg-panel p-6">
              <div className="text-[44px] font-bold leading-none tabular-nums text-ink">
                {formatInstantTime(latest.punchedAt, { seconds: true, timeZone: latest.timeZone ?? undefined })}
              </div>
              <div>
                <div className="text-3xl font-semibold text-ink">{latest.memberName ?? "-"}</div>
                <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1">
                  <Fact icon={UserRound}>{latest.memberCode ?? "-"}</Fact>
                  <Fact icon={Phone}>{latest.mobile ?? "-"}</Fact>
                  {latest.source === "MANUAL" ? <Badge variant="info">{tr("Manual")}</Badge> : <Fact icon={Cpu}>{latest.deviceName ?? "-"}</Fact>}
                  {latest.doorName && <Fact icon={DoorOpen}>{latest.doorName}</Fact>}
                </div>
              </div>
              <div className="space-y-2">
                {latest.memberships.length === 0 ? (
                  <div className="text-[15px] text-ink-3">{tr("No membership")}</div>
                ) : (
                  latest.memberships.slice(0, 4).map((m, i) => <MembershipLine key={`${m.planName}-${i}`} m={m} />)
                )}
              </div>
            </div>
            <div className={cn("flex min-w-56 flex-col justify-center rounded-xl border-2 p-6 text-center", owes ? "border-bad-border bg-bad-soft" : "border-line bg-panel")}>
              <div className="text-[13px] uppercase tracking-wide text-ink-3">{tr("Balance due")}</div>
              <div className={cn("mt-1 text-5xl font-bold tabular-nums", owes ? "text-bad" : "text-ink")}>{latest.balance}</div>
              {owes && <div className="mt-2 text-[13px] font-medium text-bad">{tr("Ask the member to pay at the desk")}</div>}
            </div>
          </div>

          {earlier.length > 0 && (
            <div>
              <div className="mb-2 text-[13px] font-semibold text-ink-2">{tr("Earlier")}</div>
              <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
                {earlier.map((v) => (
                  <div key={v.punchId} className="rounded-lg border border-line bg-panel px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[14px] font-medium text-ink">{v.memberName ?? "-"}</span>
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", v.verdict.allowed ? "bg-ok" : "bg-bad")} title={v.verdict.reason ?? tr("Allowed")} />
                    </div>
                    <div className="text-[12px] text-ink-3">{formatInstantDateTime(v.punchedAt, { timeZone: v.timeZone ?? undefined })}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
