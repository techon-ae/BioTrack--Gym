import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Cake, DoorOpen, Dumbbell, Fingerprint, Flame, IdCard, Maximize2, Minimize2, Phone, ScanFace, ShieldCheck, ShieldX, Timer, Wallet } from "lucide-react";
import { Badge, Button, EmptyState, Skeleton, cn, formatInstantTime } from "@biometric/ui";
import { permittedDaysText, SUBSCRIPTION_STATUS_LABEL, type SubscriptionStatus } from "@biometric/shared";
import { tr } from "@/i18n";
import { API_BASE_URL } from "@/lib/api-client";
import type { Visitor, VisitorMembership } from "../services/punches.service";
import { Confetti } from "./Confetti";

interface LiveMonitorViewProps {
  visitors: Visitor[];
  isLoading: boolean;
  onBack: () => void;
}

/** How long each punch stays on the screen before it goes back to waiting. */
const SHOW_SECONDS = 10;

const STATUS_VARIANT: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  ACTIVE: "success",
  PENDING: "neutral",
  STOPPED: "warning",
  EXPIRED: "danger",
};

const MembershipRow: React.FC<{ m: VisitorMembership }> = ({ m }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-5">
    <div className="flex min-w-0 items-center gap-4">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-ink text-white">
        <Dumbbell className="h-6 w-6" />
      </span>
      <div className="min-w-0">
        <div className="text-xl font-semibold text-ink">{m.planName}</div>
        <div className="mt-0.5 text-sm text-ink-3">
          {m.startDate} to {m.endDate} · {permittedDaysText(m.permittedDays)}
        </div>
      </div>
    </div>
    <div className="flex items-center gap-6">
      <div className="flex items-center gap-2">
        <Flame className="h-6 w-6 text-orange-500" />
        <div className="leading-tight">
          <div className="text-lg font-semibold tabular-nums text-ink">
            {m.visitLimit == null ? m.visitsUsed : `${m.visitsUsed} / ${m.visitLimit}`}
          </div>
          <div className="text-xs text-ink-3">{tr("visits")}</div>
        </div>
      </div>
      {m.daysLeft != null && (
        <div className="flex items-center gap-2">
          <Timer className="h-6 w-6 text-sky-600" />
          <div className="leading-tight">
            <div className="text-lg font-semibold tabular-nums text-ink">{m.daysLeft}</div>
            <div className="text-xs text-ink-3">{tr("days left")}</div>
          </div>
        </div>
      )}
      <Badge variant={STATUS_VARIANT[m.status] ?? "neutral"}>{tr(SUBSCRIPTION_STATUS_LABEL[m.status as SubscriptionStatus] ?? m.status)}</Badge>
    </div>
  </div>
);

/** The member's face photo; initials when they have none (the photo route answers 404). */
const MemberPhoto: React.FC<{ visitor: Visitor }> = ({ visitor }) => {
  const [failed, setFailed] = useState(false);
  const size = "h-80 w-80 shrink-0 rounded-3xl shadow-xl";
  if (failed) {
    return (
      <span className={cn("block overflow-hidden bg-white", size)}>
        <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
          <path fill="#a8a8a8" d="M4 100c0-18 16-25 35-30 4-1 6-3 6-8v-6h10v6c0 5 2 7 6 8 19 5 35 12 35 30z" />
          <ellipse cx="50" cy="40" rx="18" ry="22" fill="#a8a8a8" />
          <path fill="#8f8f8f" d="M31 40c-3-17 6-29 20-29 14 0 21 11 18 29-2-8-6-14-12-17-7 4-17 5-26 17z" />
        </svg>
      </span>
    );
  }
  return (
    <img
      src={`${API_BASE_URL}/members/${visitor.memberId}/photo`}
      alt=""
      onError={() => setFailed(true)}
      className={cn("object-cover", size)}
    />
  );
};

/** The empty screen while it loads: the same shape as the real one, so nothing jumps. */
export const LiveMonitorSkeleton: React.FC = () => (
  <div style={{ fontSize: "clamp(16px, 1.5vw, 44px)" }} className="flex min-h-screen flex-col gap-4 bg-surface p-8" aria-busy="true">
    <div className="flex items-center justify-between">
      <Skeleton className="h-8 w-20 rounded-full" />
      <Skeleton className="h-8 w-32 rounded-full" />
    </div>
    <div className="grid flex-1 gap-4 lg:grid-cols-[1fr_20rem]">
      <div className="overflow-hidden rounded-2xl border border-line bg-panel">
        <div className="flex items-center justify-between border-b border-line px-8 py-5">
          <Skeleton className="h-9 w-96 max-w-[60%]" />
          <Skeleton className="h-9 w-44" />
        </div>
        <div className="px-8 py-8">
          <div className="flex items-center gap-6">
            <Skeleton className="h-44 w-44 shrink-0 rounded-2xl" />
            <div className="min-w-0 flex-1 space-y-4">
              <Skeleton className="h-14 w-2/3" />
              <Skeleton className="h-5 w-1/2" />
            </div>
          </div>
          <div className="mt-8 border-y border-line py-5">
            <div className="flex items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <Skeleton className="h-12 w-12 rounded-xl" />
                <div className="space-y-2">
                  <Skeleton className="h-6 w-56" />
                  <Skeleton className="h-4 w-72" />
                </div>
              </div>
              <Skeleton className="h-10 w-64" />
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-line bg-panel p-8">
        <Skeleton className="h-16 w-16 rounded-full" />
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-16 w-40" />
        <Skeleton className="h-4 w-24" />
      </div>
    </div>
  </div>
);

/** Reception screen on its own page: the latest visitor, big, with what they owe and their memberships. */
export const LiveMonitorView: React.FC<LiveMonitorViewProps> = ({ visitors, isLoading, onBack }) => {
  const [full, setFull] = useState(Boolean(document.fullscreenElement));
  useEffect(() => {
    const onChange = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  // A browser only gives real full screen after a click or key press, so the first one asks for it.
  useEffect(() => {
    const ask = () => {
      if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => undefined);
    };
    document.addEventListener("pointerdown", ask, { once: true });
    document.addEventListener("keydown", ask, { once: true });
    return () => {
      document.removeEventListener("pointerdown", ask);
      document.removeEventListener("keydown", ask);
    };
  }, []);
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  const [newest] = visitors;
  // Each new punch is shown for SHOW_SECONDS from the moment it arrives, then the screen waits for the next one.
  // On a page load, a punch is shown only if it is that recent, so an old one does not come back.
  const [shownKey, setShownKey] = useState<string | null>(null);
  const seenKey = useRef<string | null | undefined>(undefined);
  const newestKey = newest ? `${newest.punchedAt}|${newest.memberId}` : null;
  useEffect(() => {
    if (isLoading || !newestKey) return;
    const first = seenKey.current === undefined;
    if (seenKey.current === newestKey) return;
    seenKey.current = newestKey;
    if (first && newest && Date.now() - new Date(newest.punchedAt).getTime() > SHOW_SECONDS * 1000) return;
    setShownKey(newestKey);
    const timer = window.setTimeout(() => setShownKey(null), SHOW_SECONDS * 1000);
    return () => window.clearTimeout(timer);
  }, [newestKey, isLoading]); // eslint-disable-line react-hooks/exhaustive-deps
  const latest = shownKey && shownKey === newestKey ? newest : undefined;
  const owes = latest ? Number(latest.balance) > 0 : false;
  const allowed = latest?.verdict.allowed ?? false;
  const device = latest ? (latest.source === "MANUAL" ? tr("Manual") : latest.deviceName) : null;
  const ScanIcon = latest?.verifyMode?.toUpperCase().includes("FACE") ? ScanFace : Fingerprint;
  const details: Array<[React.ElementType, string | null | undefined]> = latest
    ? [[IdCard, latest.memberCode], [Phone, latest.mobile], [ScanIcon, device], [DoorOpen, latest.doorName]]
    : [];

  if (isLoading) return <LiveMonitorSkeleton />;

  return (
    <div
      // Every size here is in rem, so on a TV a bigger root size scales the whole screen.
      style={{ fontSize: "clamp(16px, 1.5vw, 44px)" }}
      className="flex min-h-screen flex-col gap-4 bg-surface p-8"
    >
      <div className="flex items-center justify-between gap-3">
        <Button variant="outline" size="sm" onClick={onBack}>
          <ArrowLeft className="me-1 h-4 w-4 rtl:rotate-180" />
          {tr("Back")}
        </Button>
        <Button variant="outline" size="sm" onClick={toggle}>
          {full ? <Minimize2 className="me-1 h-4 w-4" /> : <Maximize2 className="me-1 h-4 w-4" />}
          {full ? tr("Exit full screen") : tr("Full screen")}
        </Button>
      </div>

      {!latest ? (
        <EmptyState
          title={newest ? tr("Waiting for the next member") : tr("Nobody has checked in yet")}
          description={tr("The next member to scan at a machine appears here.")}
        />
      ) : (
        <div className="grid flex-1 gap-4 lg:grid-cols-[1fr_20rem]">
          <section className="relative flex flex-col overflow-hidden rounded-3xl border border-line bg-panel">
            {latest.birthdayToday && <Confetti key={latest.punchId} />}
            <Dumbbell aria-hidden className="pointer-events-none absolute -bottom-10 -inset-e-10 h-72 w-72 -rotate-12 text-ink opacity-[0.04]" />
            <div role="status" className={cn("flex items-center justify-between gap-6 px-10 py-5 text-white", allowed ? "bg-ok" : "bg-bad")}>
              <div className="flex items-center gap-3 text-2xl font-semibold">
                {allowed ? <ShieldCheck className="h-8 w-8 shrink-0" /> : <ShieldX className="h-8 w-8 shrink-0" />}
                {allowed ? tr("Welcome. Membership is valid today.") : tr(latest.verdict.reason ?? "Not allowed")}
              </div>
              <div className="text-3xl font-semibold tabular-nums">
                {formatInstantTime(latest.punchedAt, { seconds: true, timeZone: latest.timeZone ?? undefined })}
              </div>
            </div>

            <div className="relative flex flex-1 items-center gap-14 px-12 py-8">
              <MemberPhoto key={latest.memberId} visitor={latest} />
              <div className="min-w-0">
                {latest.birthdayToday && (
                  <div className="mb-4 flex items-center gap-5">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-amber-400 text-white shadow-lg shadow-amber-200">
                      <Cake className="h-8 w-8" />
                    </span>
                    <span className="text-5xl font-extrabold tracking-tight text-amber-500">{tr("Happy birthday")}</span>
                  </div>
                )}
                <div className="text-8xl font-bold leading-[1.05] tracking-tight text-ink">{latest.memberName ?? "-"}</div>
                {latest.birthdayToday && <div className="mt-4 h-2 w-56 rounded-full bg-amber-400" />}
                <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-2 text-2xl text-ink-2">
                  {details.map(([Icon, text], i) =>
                    text ? (
                      <span key={i} className="inline-flex items-center gap-2.5">
                        <Icon className="h-6 w-6 text-ink-3" />
                        {text}
                      </span>
                    ) : null
                  )}
                </div>
              </div>
            </div>

            <div className="relative divide-y divide-line border-t border-line bg-white/60 px-10">
              {latest.memberships.length === 0 ? (
                <div className="py-6 text-lg text-ink-3">{tr("No membership")}</div>
              ) : (
                latest.memberships.slice(0, 3).map((m, i) => <MembershipRow key={`${m.planName}-${i}`} m={m} />)
              )}
            </div>
          </section>

          <aside
            className={cn(
              "flex flex-col items-center justify-center rounded-2xl border p-8 text-center",
              owes ? "border-bad-border bg-bad-soft" : "border-line bg-panel"
            )}
          >
            <span className={cn("flex h-16 w-16 items-center justify-center rounded-full", owes ? "bg-bad text-white" : "bg-ink text-white")}>
              <Wallet className="h-8 w-8" />
            </span>
            <div className="mt-5 text-sm font-medium uppercase tracking-widest text-ink-3">{tr("Balance due")}</div>
            <div className={cn("mt-3 text-6xl font-bold tabular-nums", owes ? "text-bad" : "text-ink")}>{latest.balance}</div>
            <div className={cn("mt-3 text-sm", owes ? "font-medium text-bad" : "text-ink-3")}>
              {owes ? tr("Ask the member to pay at the desk") : tr("Nothing owed")}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
