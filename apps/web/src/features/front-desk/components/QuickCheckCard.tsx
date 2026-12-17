import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, FileText, LogIn, Pause, Play, Plus, RefreshCw, UserPen } from "lucide-react";
import { Avatar, Button, Card, Skeleton, StatusBadge, toast } from "@biometric/ui";
import { daysLeft, fromCents, SUBSCRIPTION_STATUS_LABEL, toCents } from "@biometric/shared";
import type { CanFn } from "@/features/auth/lib/permissions";
import { errorMessage } from "@/lib/error-message";
import { memberName, memberPhotoUrl } from "@/features/members/lib/member-display";
import { membersApi } from "@/features/members/services/members.service";
import { useMembershipAction } from "@/features/memberships/hooks/useMemberships";
import { EMPTY_FILTERS } from "@/features/memberships/hooks/useMemberships";
import { membershipsApi, type MembershipRow } from "@/features/memberships/services/memberships.service";
import { MembershipDialog, type MembershipDialogMode } from "@/features/memberships/components/MembershipDialog";
import { PaymentDialog, ReasonDialog } from "@/features/memberships/components/MembershipActionDialogs";
import { punchesApi } from "@/features/punches/services/punches.service";
import { tr } from "@/i18n";

interface QuickCheckCardProps {
  memberId: string;
  can: CanFn;
  onEdit: (memberId: string) => void;
}

/** Every desk button: same width, one line, centred. */
const BTN = "w-full justify-center gap-1.5 whitespace-nowrap px-3";

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
    <dt className="text-ink-3">{label}</dt>
    <dd className="text-end font-medium text-ink">{children}</dd>
  </div>
);

/** The desk card for one member: who they are, their plan, what they owe, and the one-click actions. */
export const QuickCheckCard: React.FC<QuickCheckCardProps> = ({ memberId, can, onEdit }) => {
  const client = useQueryClient();
  const member = useQuery({ queryKey: ["quick-check", "member", memberId], queryFn: () => membersApi.getMemberById(memberId) });
  const sales = useQuery({
    queryKey: ["memberships", "quick-member", memberId],
    queryFn: () => membershipsApi.list({ ...EMPTY_FILTERS, memberId }, 1, 50),
  });
  const [dialog, setDialog] = useState<MembershipDialogMode | null>(null);
  const [paying, setPaying] = useState<MembershipRow | null>(null);
  const [stopping, setStopping] = useState<MembershipRow | null>(null);
  const activate = useMembershipAction(membershipsApi.activate, tr("Could not activate it."));
  const checkIn = useMutation({
    mutationFn: () => punchesApi.addManual({ memberId }),
    onSuccess: (res) => {
      void client.invalidateQueries({ queryKey: ["punches"] });
      if (res.warning) toast.warning(tr("Check-in added, but: {reason}", { reason: tr(res.warning) }));
      else toast.success(tr("Check-in added."));
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not add the check-in."))),
  });

  if (member.isLoading || sales.isLoading) return <Skeleton className="h-72 w-full rounded-3xl" />;
  if (!member.data) return <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{errorMessage(member.error, tr("Could not load this member."))}</p>;

  const m = member.data;
  const today = sales.data?.today ?? new Date().toISOString().slice(0, 10);
  const all = (sales.data?.items ?? []).filter((r) => r.status !== "CANCELLED");
  // Newest sale first; that is the plan they are on now.
  const current = all[0] ?? null;
  const owedRows = all.filter((r) => toCents(r.totalAmount) - toCents(r.paidAmount) > 0);
  const owed = owedRows.reduce((sum, r) => sum + toCents(r.totalAmount) - toCents(r.paidAmount), 0);
  const dues = owedRows.map((r) => r.nextDueDate).filter((d): d is string => !!d).sort();
  const name = memberName(m);
  const photo = memberPhotoUrl(m);
  const left = current ? daysLeft(current.endDate, today) : 0;
  const canSell = can("memberships", "create");
  const canChange = can("memberships", "update");

  return (
    <Card className="space-y-4 border border-slate-200 bg-white p-5">
      <div className="flex items-center gap-4">
        {photo ? <img src={photo} alt="" className="h-20 w-20 shrink-0 rounded-2xl object-cover" /> : <Avatar name={name} size="lg" className="h-20 w-20 rounded-2xl text-xl" />}
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-ink">{name}</h2>
          <p className="truncate text-sm text-ink-2">{[m.memberCode, m.mobile ?? m.phone].filter(Boolean).join(" . ")}</p>
          {current && (
            <div className="mt-1.5 flex items-center gap-2">
              <StatusBadge status={current.status} label={tr(SUBSCRIPTION_STATUS_LABEL[current.status])} />
              {current.status === "EXPIRED" && <span className="text-sm font-semibold text-bad">{tr("EXPIRED")}</span>}
            </div>
          )}
        </div>
      </div>

      {current ? (
        <dl className="divide-y divide-slate-100 rounded-2xl bg-slate-50 px-4 py-1.5">
          <Row label={tr("Plan")}>{current.planName}</Row>
          <Row label={tr("Starts")}>{current.startDate}</Row>
          <Row label={tr("Ends")}>
            {current.endDate}
            {current.status === "ACTIVE" && <span className={`ms-2 text-xs ${left <= 7 ? "text-bad" : "text-ink-3"}`}>{tr("{left} days left", { left })}</span>}
          </Row>
          {current.visitLimit != null && <Row label={tr("Visits left")}>{Math.max(current.visitLimit - current.visitsUsed, 0)}</Row>}
          <Row label={tr("Owes")}>
            <span className={owed > 0 ? "text-bad" : undefined}>{fromCents(owed)}</span>
          </Row>
          {owed > 0 && dues[0] && <Row label={tr("Next due date")}><span className={dues[0] < today ? "text-bad" : undefined}>{dues[0]}</span></Row>}
        </dl>
      ) : (
        <p className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-ink-2">{tr("No membership yet.")}</p>
      )}

      <div className="grid grid-cols-2 gap-2">
        {can("punches", "create") && (
          <Button variant="primary" className={BTN} disabled={checkIn.isPending} onClick={() => checkIn.mutate()}>
            <LogIn className="h-4 w-4" />
            {tr("Check in")}
          </Button>
        )}
        {canSell && current && (
          <Button variant="outline" className={BTN} onClick={() => setDialog({ kind: "renew", row: current })}>
            <RefreshCw className="h-4 w-4" />
            {tr("Renew")}
          </Button>
        )}
        {canSell && (
          <Button variant="outline" className={BTN} onClick={() => setDialog({ kind: "new", member: { id: m.id, label: `${name} (${m.memberCode})` } })}>
            <Plus className="h-4 w-4" />
            {tr("Add membership")}
          </Button>
        )}
        {canChange && owedRows[0] && (
          <Button variant="outline" className={BTN} onClick={() => setPaying(owedRows[0])}>
            <Banknote className="h-4 w-4" />
            {tr("Take payment")}
          </Button>
        )}
        {canChange && current?.status === "ACTIVE" && current.maxStopDays > current.stopDaysUsed && (
          <Button variant="outline" className={BTN} onClick={() => setStopping(current)}>
            <Pause className="h-4 w-4" />
            {tr("Hold")}
          </Button>
        )}
        {canChange && current?.status === "STOPPED" && (
          <Button variant="outline" className={BTN} disabled={activate.isPending} onClick={() => activate.mutate(current.id)}>
            <Play className="h-4 w-4" />
            {tr("Release")}
          </Button>
        )}
        {current && (
          <Button variant="outline" className={BTN} onClick={() => membershipsApi.openInvoice(current.id, "small").catch((err) => toast.error(errorMessage(err, tr("Could not open the invoice."))))}>
            <FileText className="h-4 w-4" />
            {tr("Receipt")}
          </Button>
        )}
        {can("members", "update") && (
          <Button variant="outline" className={BTN} onClick={() => onEdit(m.id)}>
            <UserPen className="h-4 w-4" />
            {tr("Edit member")}
          </Button>
        )}
      </div>

      <MembershipDialog mode={dialog} today={today} onClose={() => setDialog(null)} />
      <PaymentDialog row={paying} onClose={() => setPaying(null)} />
      <ReasonDialog action={stopping ? { kind: "stop", row: stopping } : null} onClose={() => setStopping(null)} />
    </Card>
  );
};
