import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileText, Plus } from "lucide-react";
import { Button, Skeleton, StatusBadge } from "@biometric/ui";
import { SUBSCRIPTION_STATUS_LABEL, toCents } from "@biometric/shared";
import { toast } from "@biometric/ui";
import { useAuth } from "@/features/auth/context/AuthContext";
import { usePermissions } from "@/features/auth/hooks/usePermissions";
import { MembershipDialog } from "@/features/memberships/components/MembershipDialog";
import { EMPTY_FILTERS } from "@/features/memberships/hooks/useMemberships";
import { membershipsApi } from "@/features/memberships/services/memberships.service";
import { errorMessage } from "@/lib/error-message";
import { tr } from "@/i18n";

/** One member's memberships, newest first, with a button to sell another. */
export const MemberMemberships: React.FC<{
  memberId: string;
  memberLabel: string;
  /** When given, the sell form is opened by the parent (so it can step out of the way) instead of on top of it here. */
  onSell?: (today: string) => void;
}> = ({ memberId, memberLabel, onSell }) => {
  const { user } = useAuth();
  const { can } = usePermissions(user, "members");
  const canRead = can("memberships", "read");
  const [selling, setSelling] = useState(false);
  const list = useQuery({
    // Under the memberships key, so selling or paying refreshes it.
    queryKey: ["memberships", "of-member", memberId],
    queryFn: () => membershipsApi.list({ ...EMPTY_FILTERS, memberId }, 1, 50),
    enabled: canRead,
  });
  // Kept the same object while open: a new one would reset the sell form.
  const sale = useMemo(
    () => (selling ? { kind: "new" as const, member: { id: memberId, label: memberLabel } } : null),
    [selling, memberId, memberLabel]
  );
  if (!canRead) return null;
  const rows = list.data?.items ?? [];

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-2">{tr("Memberships")}</h3>
        {can("memberships", "create") && (
          <Button type="button" variant="secondary" size="sm" className="gap-1.5" onClick={() => (onSell ? onSell(list.data?.today ?? new Date().toISOString().slice(0, 10)) : setSelling(true))}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {tr("Add membership")}
          </Button>
        )}
      </div>
      {list.isLoading ? (
        <Skeleton className="h-12 w-full rounded-2xl" />
      ) : rows.length === 0 ? (
        <p className="text-sm text-ink-3">{tr("No membership yet.")}</p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((m) => {
            const owed = (toCents(m.totalAmount) - toCents(m.paidAmount)) / 100;
            return (
              <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
                <span className="font-medium text-ink">{m.planName}</span>
                <span className="text-ink-2">{`${m.startDate} - ${m.endDate}`}</span>
                {owed > 0 && m.status !== "CANCELLED" && <span className="text-bad">{tr("Owes {amount}", { amount: owed.toFixed(2) })}</span>}
                <span className="ms-auto flex items-center gap-2">
                  <StatusBadge status={m.status} label={tr(SUBSCRIPTION_STATUS_LABEL[m.status])} />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={tr("Invoice (A4)")}
                    title={tr("Invoice (A4)")}
                    onClick={() => membershipsApi.openInvoice(m.id, "full").catch((err) => toast.error(errorMessage(err, tr("Could not open the invoice."))))}
                  >
                    <FileText className="h-3.5 w-3.5" />
                  </Button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {!onSell && <MembershipDialog
        mode={sale}
        today={list.data?.today ?? new Date().toISOString().slice(0, 10)}
        onClose={() => setSelling(false)}
      />}
    </section>
  );
};
