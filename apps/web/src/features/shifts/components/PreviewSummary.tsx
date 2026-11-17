import React from "react";
import { AlertTriangle, CheckCircle2, Users, cn } from "@biometric/ui";
import type { PreviewSummary as Summary } from "../services/shifts.service";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The answer before the detail: how many people, and how many have a problem to fix (no shift
 * on a working day, or two shifts that clash). "Needs attention" lists only those people.
 */
export const PreviewSummary: React.FC<{
  /** Undefined while loading or after an error; null when too many people match to count. */
  summary: Summary | null | undefined;
  loading: boolean;
  attention: boolean;
  onAttention: (on: boolean) => void;
}> = ({ summary, loading, attention, onAttention }) => {
  const problems = summary ? summary.missing + summary.clashes : 0;
  // Nothing to fix: say nothing. The bar only appears when someone needs attention.
  if (summary && problems === 0 && !attention) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm" aria-live="polite">
        {summary === undefined ? (
          loading && <span className="text-slate-400">Counting...</span>
        ) : summary === null ? (
          <span className="text-slate-500">Too many people to count here. Pick a branch or department to see daily totals and problems.</span>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <Users className="h-4 w-4 text-slate-400" aria-hidden="true" />
              <strong className="font-semibold text-slate-900">{count(summary.people, "person", "people")}</strong>
            </span>
            {problems === 0 ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Everyone has a shift on every working day
              </span>
            ) : (
              <>
                {summary.missing > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-amber-800">
                    <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    <span>
                      <strong className="font-semibold">{count(summary.missing, "person", "people")}</strong> with no shift on a working day
                    </span>
                  </span>
                )}
                {summary.clashes > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-amber-800">
                    <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    <span>
                      <strong className="font-semibold">{count(summary.clashes, "person", "people")}</strong> with two shifts that clash
                    </span>
                  </span>
                )}
              </>
            )}
          </>
        )}
      </p>
      <button
        type="button"
        aria-pressed={attention}
        disabled={!attention && problems === 0}
        onClick={() => onAttention(!attention)}
        title={problems === 0 && !attention ? "Nothing needs attention" : "Only people with no shift on a working day, or two shifts that clash"}
        className={cn(
          "inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1",
          "disabled:cursor-not-allowed disabled:opacity-50",
          attention ? "border-amber-300 bg-amber-50 text-amber-900" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
        )}
      >
        <AlertTriangle className={cn("h-4 w-4", attention ? "text-amber-600" : "text-slate-400")} aria-hidden="true" />
        Needs attention
      </button>
    </div>
  );
};
