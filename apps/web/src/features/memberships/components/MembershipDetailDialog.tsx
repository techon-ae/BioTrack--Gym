import React from "react";
import { useQuery } from "@tanstack/react-query";
import { EmptyState, FormDialog, Skeleton } from "@biometric/ui";
import { SUBSCRIPTION_STATUS_LABEL, type SubscriptionStatus } from "@biometric/shared";
import { membershipKeys } from "../hooks/useMemberships";
import { membershipsApi } from "../services/memberships.service";
import { tr } from "@/i18n";
import { daysLabel } from "../../gym-setup/components/duration";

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
    <FormDialog open onOpenChange={(o) => !o && onClose()} title={m ? tr("Membership {invoiceNumber}", { invoiceNumber: m.invoiceNumber }) : tr("Membership")} size="md" hideFooter>
      {!m ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2">
          <section>
            <h3 className="text-xs font-semibold uppercase text-ink-3 mb-2">{tr("Details")}</h3>
            <Row label={tr("Member")}>{`${m.memberName} (${m.memberCode})`}</Row>
            <Row label={tr("Plan")}>{m.planName}</Row>
            <Row label={tr("Branch")}>{m.branchName}</Row>
            <Row label={tr("Trainer")}>{m.trainerName ?? tr("None")}</Row>
            <Row label={tr("Dates")}>{tr("{startDate} to {endDate}", { startDate: m.startDate, endDate: m.endDate })}</Row>
            <Row label={tr("Status")}>{tr(SUBSCRIPTION_STATUS_LABEL[m.status as SubscriptionStatus] ?? m.status)}</Row>
            <Row label={tr("Days")}>{daysLabel(m.permittedDays)}</Row>
            <Row label={tr("Visits")}>{m.visitLimit == null ? tr("{visitsUsed} (no limit)", { visitsUsed: m.visitsUsed }) : tr("{visitsUsed} of {visitLimit}", { visitsUsed: m.visitsUsed, visitLimit: m.visitLimit })}</Row>
            <Row label={tr("Stop days used")}>{tr("{stopDaysUsed} of {maxStopDays}", { stopDaysUsed: m.stopDaysUsed, maxStopDays: m.maxStopDays })}</Row>
            <Row label={tr("Price")}>{m.price}</Row>
            <Row label={tr("Discount")}>{m.discountAmount}</Row>
            <Row label={tr("Final price")}>{m.totalAmount}</Row>
            <Row label={tr("Paid")}>{m.paidAmount}</Row>
            {m.notes && <Row label={tr("Notes")}>{m.notes}</Row>}
          </section>
          <section className="space-y-6">
            <div>
              <h3 className="text-xs font-semibold uppercase text-ink-3 mb-2">{tr("Payments")}</h3>
              {m.payments.length === 0 ? (
                <EmptyState title={tr("No payments yet")} />
              ) : (
                m.payments.map((p) => (
                  <Row key={p.id} label={`${p.paidAt.slice(0, 10)} ${p.method}${p.reference ? ` (${p.reference})` : ""}`}>
                    {p.voidedAt ? <s>{p.amount}</s> : p.amount}
                  </Row>
                ))
              )}
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase text-ink-3 mb-2">{tr("History")}</h3>
              {m.events.map((e) => (
                <Row key={e.id} label={`${e.eventDate} ${tr(EVENT_LABEL[e.event] ?? e.event)}`}>
                  <span>
                    {e.newEndDate && e.oldEndDate !== e.newEndDate ? tr("ends {newEndDate}", { newEndDate: e.newEndDate }) : ""}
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
