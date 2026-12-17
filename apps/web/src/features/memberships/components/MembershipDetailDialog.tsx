import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Avatar,
  Button,
  EmptyState,
  FormDialog,
  Skeleton,
  StatusBadge,
} from "@biometric/ui";
import {
  SUBSCRIPTION_STATUS_LABEL,
  daysLeft,
  fromCents,
  toCents,
  type SubscriptionStatus,
} from "@biometric/shared";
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

const Tile: React.FC<{
  label: string;
  value: string;
  tone?: "bad" | "good";
}> = ({ label, value, tone }) => (
  <div className="rounded-xl border border-line bg-slate-50/60 px-4 py-3">
    <div className="text-xs text-ink-3">{label}</div>
    <div
      className={`mt-0.5 text-lg font-semibold tabular-nums ${tone === "bad" ? "text-bad" : tone === "good" ? "text-emerald-600" : "text-ink"}`}
    >
      {value}
    </div>
  </div>
);

const Fact: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div className="min-w-0">
    <dt className="text-xs text-ink-3">{label}</dt>
    <dd className="mt-0.5 break-words text-sm text-ink">{children}</dd>
  </div>
);

const Heading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-3">
    {children}
  </h3>
);

const SHOWN = 5;

/** The first few rows of a long list, with a button for the rest. */
function Limited<T>({
  items,
  children,
}: {
  items: T[];
  children: (item: T) => React.ReactNode;
}) {
  const [all, setAll] = useState(false);
  const rows = all ? items : items.slice(0, SHOWN);
  return (
    <>
      {rows.map(children)}
      {items.length > SHOWN && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-2"
          onClick={() => setAll((v) => !v)}
        >
          {all ? tr("Show less") : tr("Show all {n}", { n: items.length })}
        </Button>
      )}
    </>
  );
}

/** One membership: who, how long, the money, and what happened to it (payments, stops, renewals). */
export const MembershipDetailDialog: React.FC<{
  id: string | null;
  onClose: () => void;
}> = ({ id, onClose }) => {
  const query = useQuery({
    queryKey: membershipKeys.detail(id ?? ""),
    queryFn: () => membershipsApi.detail(id!),
    enabled: !!id,
  });
  if (!id) return null;
  const m = query.data;
  const owed = m
    ? Math.max(0, toCents(m.totalAmount) - toCents(m.paidAmount))
    : 0;
  const running = m && (m.status === "ACTIVE" || m.status === "PENDING");
  const left = m ? daysLeft(m.endDate, m.today) : 0;

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={
        m
          ? tr("Membership {invoiceNumber}", { invoiceNumber: m.invoiceNumber })
          : tr("Membership")
      }
      size="lg"
      hideFooter
    >
      {!m ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-4">
            <Avatar name={m.memberName} size="lg" tone="blue" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-base font-semibold text-ink">
                {m.memberName}
              </div>
              <div className="text-sm text-ink-3">
                {m.memberCode} · {m.planName} · {m.branchName}
              </div>
            </div>
            <div className="text-end">
              <StatusBadge
                status={m.status}
                label={tr(
                  SUBSCRIPTION_STATUS_LABEL[m.status as SubscriptionStatus] ??
                    m.status,
                )}
              />
              <div className="mt-1 text-sm text-ink-2">
                {tr("{startDate} to {endDate}", {
                  startDate: m.startDate,
                  endDate: m.endDate,
                })}
              </div>
              {running && (
                <div
                  className={`text-xs ${left <= 7 ? "text-bad" : "text-ink-3"}`}
                >
                  {left === 1
                    ? tr("last day")
                    : tr("{left} days left", { left })}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label={tr("Price")} value={m.price} />
            <Tile label={tr("Final price")} value={m.totalAmount} />
            <Tile
              label={tr("Paid")}
              value={m.paidAmount}
              tone={owed === 0 ? "good" : undefined}
            />
            <Tile
              label={tr("Owes")}
              value={fromCents(owed)}
              tone={owed > 0 ? "bad" : undefined}
            />
          </div>

          <div className="grid gap-8 sm:grid-cols-2">
            <section>
              <Heading>{tr("Terms")}</Heading>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
                <Fact label={tr("Trainer")}>{m.trainerName ?? tr("None")}</Fact>
                <Fact label={tr("Days")}>{daysLabel(m.permittedDays)}</Fact>
                <Fact label={tr("Visits")}>
                  {m.visitLimit == null
                    ? tr("{visitsUsed} (no limit)", {
                        visitsUsed: m.visitsUsed,
                      })
                    : tr("{visitsUsed} of {visitLimit}", {
                        visitsUsed: m.visitsUsed,
                        visitLimit: m.visitLimit,
                      })}
                </Fact>
                <Fact label={tr("Stop days used")}>
                  {tr("{stopDaysUsed} of {maxStopDays}", {
                    stopDaysUsed: m.stopDaysUsed,
                    maxStopDays: m.maxStopDays,
                  })}
                </Fact>
                <Fact label={tr("Discount")}>{m.discountAmount}</Fact>
                {m.nextDueDate && owed > 0 && (
                  <Fact label={tr("Next due date")}>{m.nextDueDate}</Fact>
                )}
                {m.notes && (
                  <div className="col-span-2">
                    <Fact label={tr("Notes")}>{m.notes}</Fact>
                  </div>
                )}
              </dl>
            </section>

            <section className="space-y-6">
              <div>
                <Heading>{tr("Payments")}</Heading>
                {m.payments.length === 0 ? (
                  <EmptyState title={tr("No payments yet")} />
                ) : (
                  <ul className="divide-y divide-line rounded-xl border border-line">
                    <Limited items={m.payments}>
                      {(p) => (
                        <li
                          key={p.id}
                          className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                        >
                          <span className="min-w-0">
                            <span className="text-ink">{p.method}</span>
                            <span className="block text-xs text-ink-3">
                              {p.paidAt.slice(0, 10)}
                              {p.reference ? ` · ${p.reference}` : ""}
                            </span>
                          </span>
                          <span className="font-medium tabular-nums text-ink">
                            {p.voidedAt ? (
                              <s className="text-ink-3">{p.amount}</s>
                            ) : (
                              p.amount
                            )}
                          </span>
                        </li>
                      )}
                    </Limited>
                  </ul>
                )}
              </div>

              <div>
                <Heading>{tr("History")}</Heading>
                <ol className="relative space-y-3 border-s border-line ps-4">
                  <Limited items={[...m.events].reverse()}>
                    {(e) => (
                      <li key={e.id} className="relative text-sm">
                        <span className="absolute -start-[21px] top-1.5 h-2 w-2 rounded-full bg-slate-300" />
                        <div className="flex justify-between gap-3">
                          <span className="font-medium text-ink">
                            {tr(EVENT_LABEL[e.event] ?? e.event)}
                          </span>
                          <span className="text-xs text-ink-3">
                            {e.eventDate}
                          </span>
                        </div>
                        <div className="text-xs text-ink-3">
                          {[
                            e.newEndDate && e.oldEndDate !== e.newEndDate
                              ? tr("ends {newEndDate}", {
                                  newEndDate: e.newEndDate,
                                })
                              : "",
                            e.reason,
                            e.by,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      </li>
                    )}
                  </Limited>
                </ol>
              </div>
            </section>
          </div>
        </div>
      )}
    </FormDialog>
  );
};
