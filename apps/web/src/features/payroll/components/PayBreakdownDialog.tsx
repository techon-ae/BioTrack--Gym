import React from "react";
import { Download, FormDialog } from "@biometric/ui";
import { FORMULA_VARIABLES, formatAmount, type PayExtraSource, type PayrollRunLine } from "@biometric/shared";
import { money, monthLabel } from "../lib/run-format";
import { payrollApi } from "../services/payroll.service";

interface PayBreakdownDialogProps {
  line: PayrollRunLine | null;
  currency: string;
  month: string;
  onClose: () => void;
  /** Set when the month is finalised: the payslip can be downloaded. */
  finalRunId?: string | null;
}

const EXTRA_SOURCE_LABELS: Record<PayExtraSource, string> = {
  EXTRA: "One-off",
  ADVANCE: "Salary advance",
  ADVANCE_BACK: "Advance taken back",
  REIMBURSEMENT: "Reimbursement",
  LOAN: "Loan paid out",
  LOAN_INSTALMENT: "Loan instalment",
};

const Row: React.FC<{ label: React.ReactNode; value: React.ReactNode; strong?: boolean }> = ({ label, value, strong }) => (
  <div className={`flex items-start justify-between gap-4 py-1.5 ${strong ? "font-semibold text-ink-1" : ""}`}>
    <div>{label}</div>
    <div className="shrink-0 tabular-nums">{value}</div>
  </div>
);

/** How one person's pay for the month was worked out, from the copy kept with it. */
export const PayBreakdownDialog: React.FC<PayBreakdownDialogProps> = ({ line, currency, month, onClose, finalRunId }) => {
  const details = line?.details;
  return (
    <FormDialog
      open={line !== null}
      onOpenChange={(open) => !open && onClose()}
      size="md"
      title={line ? `${line.name}, ${monthLabel(month)}` : "Pay"}
      description={line ? `${line.code}${line.departmentName ? `, ${line.departmentName}` : ""}` : undefined}
      cancelLabel="Close"
    >
      {line && details && (
        <div className="mt-4 space-y-4 text-sm text-ink-2">
          {finalRunId && (
            <a
              href={payrollApi.payslipUrl(finalRunId, line.employeeId)}
              download
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 text-[13px] font-medium text-ink shadow-sm hover:border-slate-400 hover:bg-row-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download payslip
            </a>
          )}
          {line.problems.length > 0 && (
            <ul className="space-y-1 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700">
              {line.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          {line.warnings.length > 0 && (
            <ul className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-800">
              {line.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          <div className="divide-y divide-slate-100">
            <Row
              label={
                <>
                  <p>Basic salary</p>
                  {details.salaries.map((s) => (
                    <p key={s.from} className="text-xs text-ink-3">
                      {formatAmount(s.amount)} a month, {s.from} to {s.to} ({s.days} of {details.calendarDays} days)
                    </p>
                  ))}
                </>
              }
              value={money(line.basic, currency)}
            />
            {details.lines.map((l) => (
              <Row
                key={l.formulaId}
                label={
                  <>
                    <p>{l.name}</p>
                    <code className="break-all text-xs text-ink-3">{l.expression}</code>
                  </>
                }
                value={l.amount === null ? "Not worked out" : `${l.effect === "ADD" ? "+" : "-"} ${money(l.amount, currency)}`}
              />
            ))}
            {(details.extras ?? []).map((x) => (
              <Row
                key={`${x.source}-${x.refId}`}
                label={
                  <>
                    <p>{x.name}</p>
                    <p className="text-xs text-ink-3">{EXTRA_SOURCE_LABELS[x.source]}</p>
                  </>
                }
                value={`${x.effect === "ADD" ? "+" : "-"} ${money(x.amount, currency)}`}
              />
            ))}
            <Row label="Net pay" value={money(line.net, currency)} strong />
          </div>
          <div>
            <p className="mb-1 font-medium text-ink-1">Figures used</p>
            <div className="grid gap-x-6 text-xs sm:grid-cols-2">
              {/* The database does not keep the order of the saved figures, so the list of variables gives it. */}
              {FORMULA_VARIABLES.filter((v) => v.name in details.figures).map((v) => (
                <Row
                  key={v.name}
                  label={v.label}
                  value={v.name === "basic_salary" ? formatAmount(String(details.figures[v.name])) : details.figures[v.name]}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </FormDialog>
  );
};
