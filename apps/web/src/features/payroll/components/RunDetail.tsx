import React, { useEffect, useMemo, useState } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  FilterBar,
  SearchField,
  StatCard,
  ToggleGroup,
  ToggleGroupItem,
  type ColumnDef,
} from "@biometric/ui";
import { Role, type PayrollRunLine } from "@biometric/shared";
import { useAuth } from "../../auth/hooks/useAuth";
import type { CanFn } from "../../auth/lib/permissions";
import { usePayrollRun, usePayrollRunMutations } from "../hooks/usePayrollRuns";
import { dateTime, money, monthLabel } from "../lib/run-format";
import { PayBreakdownDialog } from "./PayBreakdownDialog";

const PAGE_SIZE = 25;

interface RunDetailProps {
  runId: string;
  can: CanFn;
  companyWide: boolean;
  onBack: () => void;
}

type Asking = "finalise" | "reopen" | "remove" | null;

/** One month: the totals, each person's pay, and finalising it. */
export const RunDetail: React.FC<RunDetailProps> = ({ runId, can, companyWide, onBack }) => {
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [attention, setAttention] = useState(false);
  const [shown, setShown] = useState<PayrollRunLine | null>(null);
  const [asking, setAsking] = useState<Asking>(null);
  const isAdmin = useAuth().user?.role === Role.COMPANY_ADMIN;
  const { calculate, finalise, reopen, remove } = usePayrollRunMutations();

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchText.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchText]);

  const query = usePayrollRun(runId, { page, pageSize: PAGE_SIZE, search, attention });
  const run = query.data?.run;
  const currency = run?.currency ?? "";
  const draft = run?.status === "DRAFT";
  const leftOut = query.data?.leftOut ?? [];

  const columns = useMemo<ColumnDef<PayrollRunLine>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-ink-1">{row.original.name}</p>
            <p className="text-xs text-ink-3">
              {row.original.code}
              {row.original.departmentName ? `, ${row.original.departmentName}` : ""}
            </p>
          </div>
        ),
      },
      { id: "basic", header: "Basic", cell: ({ row }) => money(row.original.basic, currency) },
      { id: "additions", header: "Additions", cell: ({ row }) => money(row.original.additions, currency) },
      { id: "deductions", header: "Deductions", cell: ({ row }) => money(row.original.deductions, currency) },
      { id: "net", header: "Net pay", cell: ({ row }) => <span className="font-medium text-ink-1">{money(row.original.net, currency)}</span> },
      {
        id: "check",
        header: "To check",
        cell: ({ row }) => {
          const { problems, warnings } = row.original;
          if (problems.length) return <Badge variant="danger">{problems.length === 1 ? "1 problem" : `${problems.length} problems`}</Badge>;
          if (warnings.length) return <Badge variant="warning">{warnings.length === 1 ? "1 warning" : `${warnings.length} warnings`}</Badge>;
          return <span className="text-ink-3">Nothing</span>;
        },
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button size="sm" variant="outline" onClick={() => setShown(row.original)}>
              Details
            </Button>
          </div>
        ),
      },
    ],
    [currency]
  );

  const close = { onSuccess: () => setAsking(null), onError: () => setAsking(null) };
  const confirm = () => {
    if (!run) return;
    if (asking === "finalise") finalise.mutate({ id: run.id, calculatedAt: run.calculatedAt }, close);
    if (asking === "reopen") reopen.mutate(run.id, close);
    if (asking === "remove") remove.mutate(run.id, { ...close, onSuccess: onBack });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" variant="outline" onClick={onBack}>
            All months
          </Button>
          {run && (
            <>
              <h2 className="text-base font-semibold text-ink-1">{monthLabel(run.month)}</h2>
              <Badge variant={draft ? "warning" : "success"}>{draft ? "Draft" : "Finalised"}</Badge>
              <span className="text-xs text-ink-3">
                {run.finalisedAt ? `Finalised ${dateTime(run.finalisedAt)}` : `Calculated ${dateTime(run.calculatedAt)}`}
              </span>
            </>
          )}
        </div>
        {run && companyWide && (
          <div className="flex flex-wrap gap-2">
            {draft && can("payroll", "delete") && (
              <Button size="sm" variant="outline" onClick={() => setAsking("remove")}>
                Remove draft
              </Button>
            )}
            {draft && can("payroll", "create") && (
              <Button size="sm" variant="outline" disabled={calculate.isPending} onClick={() => calculate.mutate(run.month)}>
                {calculate.isPending ? "Calculating..." : "Calculate again"}
              </Button>
            )}
            {draft && can("payroll", "update") && (
              <Button size="sm" disabled={run.withProblems > 0 || run.inputsChanged} onClick={() => setAsking("finalise")}>
                Finalise
              </Button>
            )}
            {!draft && isAdmin && (
              <Button size="sm" variant="outline" onClick={() => setAsking("reopen")}>
                Reopen
              </Button>
            )}
          </div>
        )}
      </div>

      {query.isError ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {query.error instanceof Error ? query.error.message : "Could not load this month."}
        </p>
      ) : (
        <>
          {run && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="People" value={run.people} hint={run.withProblems ? `${run.withProblems} with problems` : undefined} />
              <StatCard label="Basic" value={money(run.basic, currency)} />
              <StatCard label="Additions" value={money(run.additions, currency)} hint={`Deductions ${money(run.deductions, currency)}`} />
              <StatCard label="Net pay" value={money(run.net, currency)} />
            </div>
          )}
          {run?.inputsChanged && draft && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              One-off pay of this month changed after it was calculated. Calculate it again before finalising.
            </p>
          )}
          {leftOut.length > 0 && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Left out because they have no salary for this month: {leftOut.slice(0, 20).map((p) => `${p.name} (${p.code})`).join(", ")}
              {leftOut.length > 20 ? ` and ${leftOut.length - 20} more` : ""}.
            </p>
          )}
          <FilterBar className="justify-start">
            <SearchField value={searchText} onValueChange={setSearchText} placeholder="Search name or ID..." />
            <ToggleGroup
              type="single"
              variant="segmented"
              aria-label="Which people"
              value={attention ? "check" : "all"}
              onValueChange={(value) => {
                if (!value) return;
                setAttention(value === "check");
                setPage(1);
              }}
            >
              <ToggleGroupItem value="all">Everyone</ToggleGroupItem>
              <ToggleGroupItem value="check">To check</ToggleGroupItem>
            </ToggleGroup>
          </FilterBar>
          <DataTable
            columns={columns}
            data={query.data?.items ?? []}
            noun="employees"
            emptyMessage={query.isLoading ? "Loading..." : "Nobody here."}
            onRowClick={setShown}
            serverPagination={{ page, pageSize: PAGE_SIZE, total: query.data?.total ?? 0, onPageChange: setPage }}
          />
        </>
      )}

      <PayBreakdownDialog line={shown} currency={currency} month={run?.month ?? ""} finalRunId={run?.status === "FINAL" ? run.id : null} onClose={() => setShown(null)} />
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => !open && setAsking(null)}
        title={asking === "finalise" ? "Finalise this month?" : asking === "reopen" ? "Reopen this month?" : "Remove this draft?"}
        description={
          asking === "finalise"
            ? "The figures are locked as calculated. Later changes to salaries, formulas or attendance do not change them."
            : asking === "reopen"
              ? "It becomes a draft again. The figures change only when you calculate it again."
              : "The month can be calculated again later."
        }
        confirmLabel={asking === "finalise" ? "Finalise" : asking === "reopen" ? "Reopen" : "Remove"}
        variant={asking === "finalise" ? "primary" : "danger"}
        isLoading={finalise.isPending || reopen.isPending || remove.isPending}
        onConfirm={confirm}
      />
    </div>
  );
};
