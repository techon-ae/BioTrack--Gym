import React, { useEffect, useMemo, useState } from "react";
import { Button, DataTable, FilterBar, SearchField, type ColumnDef } from "@biometric/ui";
import { PAYMENT_METHOD_LABELS, Role, formatAmount, type PayrollEmployeeRow } from "@biometric/shared";
import { useAuth } from "../../auth/hooks/useAuth";
import type { CanFn } from "../../auth/lib/permissions";
import { usePayrollEmployees } from "../hooks/usePayroll";
import { usePayrollFormulas } from "../hooks/usePayrollFormulas";
import { CurrencyDialog } from "./CurrencyDialog";
import { PaymentDialog } from "./PaymentDialog";
import { SalaryDialog } from "./SalaryDialog";
import { StructureDialog } from "./StructureDialog";

const PAGE_SIZE = 25;

interface SalariesTabProps {
  can: CanFn;
  onOpen: (page: string) => void;
}

/** Each person's basic salary, how they are paid and which formulas apply to them. */
export const SalariesTab: React.FC<SalariesTabProps> = ({ can, onOpen }) => {
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [salaryOf, setSalaryOf] = useState<PayrollEmployeeRow | null>(null);
  const [paymentOf, setPaymentOf] = useState<PayrollEmployeeRow | null>(null);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [formulasOf, setFormulasOf] = useState<PayrollEmployeeRow | "many" | null>(null);
  const formulas = usePayrollFormulas();
  const { user } = useAuth();
  const own = formulasOf !== null && formulasOf !== "many" && user?.role !== Role.COMPANY_ADMIN && user?.employeeId === formulasOf.employeeId;

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchText.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchText]);

  const list = usePayrollEmployees({ page, pageSize: PAGE_SIZE, search });
  const currency = list.data?.currency ?? "";
  const today = list.data?.today ?? "";

  const columns = useMemo<ColumnDef<PayrollEmployeeRow>[]>(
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
              {row.original.endDate && row.original.endDate < today ? `, left ${row.original.endDate}` : ""}
            </p>
          </div>
        ),
      },
      {
        id: "salary",
        header: "Basic salary",
        cell: ({ row }) => {
          const { amount, effectiveFrom } = row.original;
          if (amount === null) return <span className="text-ink-3">Not set</span>;
          return (
            <div>
              <p className="font-medium text-ink-1">
                {formatAmount(amount)} {currency}
              </p>
              <p className="text-xs text-ink-3">{effectiveFrom! > today ? `Starts ${effectiveFrom}` : `Since ${effectiveFrom}`}</p>
            </div>
          );
        },
      },
      {
        id: "method",
        header: "Paid by",
        cell: ({ row }) =>
          row.original.paymentMethod ? PAYMENT_METHOD_LABELS[row.original.paymentMethod] : <span className="text-ink-3">Not set</span>,
      },
      {
        id: "formulas",
        header: "Formulas",
        cell: ({ row }) => {
          const names = (formulas.data ?? []).filter((f) => row.original.formulaIds.includes(f.id)).map((f) => f.name);
          return names.length ? <span>{names.join(", ")}</span> : <span className="text-ink-3">None</span>;
        },
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setSalaryOf(row.original)}>
              Salary
            </Button>
            <Button size="sm" variant="outline" onClick={() => setPaymentOf(row.original)}>
              Payment
            </Button>
            <Button size="sm" variant="outline" onClick={() => setFormulasOf(row.original)}>
              Formulas
            </Button>
          </div>
        ),
      },
    ],
    [currency, today, formulas.data]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterBar className="min-w-0 flex-1 justify-start">
          <SearchField value={searchText} onValueChange={setSearchText} placeholder="Search name or ID..." />
        </FilterBar>
        <div className="flex flex-wrap gap-2">
          {can("payroll", "update") && (
            <Button size="sm" variant="outline" onClick={() => setFormulasOf("many")}>
              Set formulas for many
            </Button>
          )}
          {list.data?.canChangeCurrency && (
            <Button size="sm" variant="outline" onClick={() => setCurrencyOpen(true)}>
              Currency: {currency}
            </Button>
          )}
          {can("reports", "read") && (
            <Button size="sm" variant="outline" onClick={() => onOpen("reports/summary_payroll")}>
              Payroll attendance
            </Button>
          )}
        </div>
      </div>
      {list.isError ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {list.error instanceof Error ? list.error.message : "Could not load payroll."}
        </p>
      ) : (
        <DataTable
          columns={columns}
          data={list.data?.items ?? []}
          noun="employees"
          emptyMessage={list.isLoading ? "Loading..." : "Nobody here."}
          serverPagination={{ page, pageSize: PAGE_SIZE, total: list.data?.total ?? 0, onPageChange: setPage }}
        />
      )}
      <SalaryDialog
        row={salaryOf}
        currency={currency}
        canAdd={can("payroll", "create")}
        canRemove={can("payroll", "delete")}
        onClose={() => setSalaryOf(null)}
      />
      <PaymentDialog row={paymentOf} canEdit={can("payroll", "update")} onClose={() => setPaymentOf(null)} />
      <StructureDialog target={formulasOf} canEdit={can("payroll", "update")} own={own} onClose={() => setFormulasOf(null)} />
      <CurrencyDialog open={currencyOpen} currency={currency} onClose={() => setCurrencyOpen(false)} />
    </div>
  );
};
