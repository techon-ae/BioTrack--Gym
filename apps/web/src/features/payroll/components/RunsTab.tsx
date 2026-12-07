import React, { useMemo, useState } from "react";
import { Badge, Button, DataTable, Input, type ColumnDef } from "@biometric/ui";
import type { PayrollRunSummary } from "@biometric/shared";
import { useAuth } from "../../auth/hooks/useAuth";
import type { CanFn } from "../../auth/lib/permissions";
import { usePayrollRunMutations, usePayrollRuns } from "../hooks/usePayrollRuns";
import { dateTime, lastMonth, money, monthLabel } from "../lib/run-format";
import { RunDetail } from "./RunDetail";

/** The months worked out so far. Choosing one opens each person's pay. */
export const RunsTab: React.FC<{ can: CanFn }> = ({ can }) => {
  const list = usePayrollRuns();
  const { calculate } = usePayrollRunMutations();
  const [month, setMonth] = useState(lastMonth);
  const [openId, setOpenId] = useState<string | null>(null);
  // A payroll covers the whole company, so only accounts that see all of it calculate one.
  const companyWide = useAuth().user?.scope?.kind === "ALL";

  const columns = useMemo<ColumnDef<PayrollRunSummary>[]>(
    () => [
      { id: "month", header: "Month", cell: ({ row }) => <span className="font-medium text-ink-1">{monthLabel(row.original.month)}</span> },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) =>
          row.original.status === "FINAL" ? (
            <Badge variant="success">Finalised</Badge>
          ) : (
            <Badge variant={row.original.withProblems ? "danger" : "warning"}>
              {row.original.withProblems ? `Draft, ${row.original.withProblems} with problems` : "Draft"}
            </Badge>
          ),
      },
      { id: "people", header: "People", cell: ({ row }) => row.original.people },
      { id: "net", header: "Net pay", cell: ({ row }) => money(row.original.net, row.original.currency) },
      { id: "calculated", header: "Calculated", cell: ({ row }) => dateTime(row.original.calculatedAt) },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button size="sm" variant="outline" onClick={() => setOpenId(row.original.id)}>
              Open
            </Button>
          </div>
        ),
      },
    ],
    []
  );

  if (openId) return <RunDetail runId={openId} can={can} companyWide={companyWide} onBack={() => setOpenId(null)} />;

  return (
    <div className="space-y-4">
      {companyWide && can("payroll", "create") && (
        <form
          className="flex flex-wrap items-end justify-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (month) calculate.mutate(month, { onSuccess: ({ id }) => setOpenId(id) });
          }}
        >
          <div className="w-52">
            <Input type="month" label="Month to calculate" value={month} max={lastMonth()} onChange={(e) => setMonth(e.target.value)} />
          </div>
          <Button size="sm" type="submit" disabled={!month || calculate.isPending}>
            {calculate.isPending ? "Calculating..." : "Calculate"}
          </Button>
        </form>
      )}
      {list.isError ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {list.error instanceof Error ? list.error.message : "Could not load the payroll."}
        </p>
      ) : (
        <DataTable
          columns={columns}
          data={list.data ?? []}
          noun="months"
          emptyMessage={list.isLoading ? "Loading..." : "No month has been calculated yet."}
          onRowClick={(run) => setOpenId(run.id)}
        />
      )}
    </div>
  );
};
