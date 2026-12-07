import React, { useMemo, useState } from "react";
import { Button, ConfirmDialog, DataTable, Plus, type ColumnDef } from "@biometric/ui";
import { FORMULA_EFFECT_LABELS, FORMULA_KIND_LABELS, leaveTypeLabel, type PayrollFormula } from "@biometric/shared";
import { useAuth } from "../../auth/hooks/useAuth";
import type { CanFn } from "../../auth/lib/permissions";
import { usePayrollFormulaMutations, usePayrollFormulas } from "../hooks/usePayrollFormulas";
import { FormulaDialog } from "./FormulaDialog";

/** The company's salary formulas. A payroll structure will choose which apply to each person. */
export const FormulasTab: React.FC<{ can: CanFn }> = ({ can }) => {
  const list = usePayrollFormulas();
  const { remove } = usePayrollFormulaMutations();
  // "new" opens an empty form.
  const [editing, setEditing] = useState<PayrollFormula | "new" | null>(null);
  const [removing, setRemoving] = useState<PayrollFormula | null>(null);
  // Formulas apply to everyone, so only accounts that see the whole company change them.
  const companyWide = useAuth().user?.scope?.kind === "ALL";
  const canEdit = companyWide && can("payroll", "update");
  const canRemove = companyWide && can("payroll", "delete");

  const columns = useMemo<ColumnDef<PayrollFormula>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-ink-1">{row.original.name}</p>
            {row.original.remarks && <p className="text-xs text-ink-3">{row.original.remarks}</p>}
          </div>
        ),
      },
      {
        id: "kind",
        header: "Type",
        cell: ({ row }) => (
          <div>
            <p>{FORMULA_KIND_LABELS[row.original.kind]}</p>
            {row.original.leaveType && <p className="text-xs text-ink-3">{leaveTypeLabel(row.original.leaveType)}</p>}
          </div>
        ),
      },
      {
        id: "expression",
        header: "Formula",
        cell: ({ row }) => <code className="break-all text-xs text-ink-2">{row.original.expression}</code>,
      },
      { id: "effect", header: "Effect", cell: ({ row }) => FORMULA_EFFECT_LABELS[row.original.effect] },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="flex justify-end gap-2">
            {canEdit && (
              <Button size="sm" variant="outline" onClick={() => setEditing(row.original)}>
                Edit
              </Button>
            )}
            {canRemove && (
              <Button size="sm" variant="outline" onClick={() => setRemoving(row.original)}>
                Remove
              </Button>
            )}
          </div>
        ),
      },
    ],
    [canEdit, canRemove]
  );

  return (
    <div className="space-y-4">
      {companyWide && can("payroll", "create") && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add formula
          </Button>
        </div>
      )}
      {list.isError ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {list.error instanceof Error ? list.error.message : "Could not load the formulas."}
        </p>
      ) : (
        <DataTable columns={columns} data={list.data ?? []} noun="formulas" emptyMessage={list.isLoading ? "Loading..." : "No formulas yet."} />
      )}
      <FormulaDialog formula={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove this formula?"
        description={removing ? `${removing.name}: ${removing.expression}` : undefined}
        confirmLabel="Remove"
        isLoading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id, { onSuccess: () => setRemoving(null) })}
      />
    </div>
  );
};
