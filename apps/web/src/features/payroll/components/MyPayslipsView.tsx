import React from "react";
import { Card, Download, EmptyState, Skeleton, Wallet } from "@biometric/ui";
import { useMyPayslips } from "../hooks/usePayrollEntries";
import { money, monthLabel } from "../lib/run-format";
import { payrollApi } from "../services/payroll.service";

/** The signed-in employee's payslips: one PDF per finalised month. */
export const MyPayslipsView: React.FC = () => {
  const query = useMyPayslips();
  const slips = query.data ?? [];

  if (query.isLoading) {
    return (
      <Card className="space-y-3 p-5">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </Card>
    );
  }
  if (query.isError) {
    return (
      <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
        {query.error instanceof Error ? query.error.message : "Could not load your payslips."}
      </p>
    );
  }
  if (!slips.length) {
    return (
      <Card>
        <EmptyState icon={Wallet} title="No payslips yet" description="A payslip appears here once your company finalises the month's pay." />
      </Card>
    );
  }
  return (
    <Card className="divide-y divide-slate-100 p-0">
      {slips.map((s) => (
        <div key={s.runId} className="flex items-center justify-between gap-4 px-5 py-3.5">
          <div>
            <p className="font-medium text-ink-1">{monthLabel(s.month)}</p>
            <p className="text-sm tabular-nums text-ink-3">Net pay {money(s.net, s.currency)}</p>
          </div>
          <a
            href={payrollApi.myPayslipUrl(s.runId)}
            download
            className="inline-flex h-9 items-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-sm font-medium text-ink shadow-sm hover:border-slate-400 hover:bg-row-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download PDF
            <span className="sr-only">for {monthLabel(s.month)}</span>
          </a>
        </div>
      ))}
    </Card>
  );
};
