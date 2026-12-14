import React from "react";
import { useQuery } from "@tanstack/react-query";
import { EmptyState, FormDialog, Skeleton } from "@biometric/ui";
import { permittedDaysText, SUBSCRIPTION_STATUS_LABEL, type SubscriptionStatus } from "@biometric/shared";
import { membershipKeys } from "../hooks/useMemberships";
import { membershipsApi } from "../services/memberships.service";

const EVENT_LABEL: Record<string, string> = {
  CREATED: "Sold",
  RENEWED: "Renewed",
  STOPPED: "Stopped",
  ACTIVATED: "Activated",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
};

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex justify-between gap-4 py-1.5 text-sm border-b border-line last:border-0">
    <span className="text-ink-3">{label}</span>
    <span className="text-ink text-right">{children}</span>
  </div>
);

/** One membership: its terms, payments and history (stops, activations, renewals). */
export const MembershipDetailDialog: React.FC<{ id: string | null; onClose: () => void }> = ({ id, onClose }) => {
  const query = useQuery({ queryKey: membershipKeys.detail(id ?? ""), queryFn: () => membershipsApi.detail(id!), enabled: !!id });
  if (!id) return null;
  const m = query.data;

  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title={m ? `Membership ${m.invoiceNumber}` : "Membership"} size="md" hideFooter>
      {!m ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2">
          <section>
            <h3 className="text-xs font-semibold uppercase text-ink-3 mb-2">Details</h3>
            <Row label="Member">{`${m.memberName} (${m.memberCode})`}</Row>
            <Row label="Plan">{m.planName}</Row>
            <Row label="Branch">{m.branchName}</Row>
            <Row label="Trainer">{m.trainerName ?? "None"}</Row>
            <Row label="Dates">{`${m.startDate} to ${m.endDate}`}</Row>
            <Row label="Status">{SUBSCRIPTION_STATUS_LABEL[m.status as SubscriptionStatus] ?? m.status}</Row>
            <Row label="Days">{permittedDaysText(m.permittedDays)}</Row>
            <Row label="Visits">{m.visitLimit == null ? `${m.visitsUsed} (no limit)` : `${m.visitsUsed} of ${m.visitLimit}`}</Row>
            <Row label="Stop days used">{`${m.stopDaysUsed} of ${m.maxStopDays}`}</Row>
            <Row label="Price">{m.price}</Row>
            <Row label="Discount">{m.discountAmount}</Row>
            <Row label="Final price">{m.totalAmount}</Row>
            <Row label="Paid">{m.paidAmount}</Row>
            {m.notes && <Row label="Notes">{m.notes}</Row>}
          </section>
          <section className="space-y-6">
            <div>
              <h3 className="text-xs font-semibold uppercase text-ink-3 mb-2">Payments</h3>
              {m.payments.length === 0 ? (
                <EmptyState title="No payments yet" />
              ) : (
                m.payments.map((p) => (
                  <Row key={p.id} label={`${p.paidAt.slice(0, 10)} ${p.method}${p.reference ? ` (${p.reference})` : ""}`}>
                    {p.voidedAt ? <s>{p.amount}</s> : p.amount}
                  </Row>
                ))
              )}
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase text-ink-3 mb-2">History</h3>
              {m.events.map((e) => (
                <Row key={e.id} label={`${e.eventDate} ${EVENT_LABEL[e.event] ?? e.event}`}>
                  <span>
                    {e.newEndDate && e.oldEndDate !== e.newEndDate ? `ends ${e.newEndDate}` : ""}
                    {e.reason ? ` ${e.reason}` : ""}
                    {e.by ? <span className="block text-xs text-ink-3">{e.by}</span> : null}
                  </span>
                </Row>
              ))}
            </div>
          </section>
        </div>
      )}
    </FormDialog>
  );
};
