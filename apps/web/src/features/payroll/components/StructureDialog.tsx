import React, { useEffect, useState } from "react";
import { FormDialog, FormField, MultiSelect } from "@biometric/ui";
import {
  FORMULA_EFFECT_LABELS,
  FORMULA_KIND_LABELS,
  MAX_STRUCTURE_PEOPLE,
  structureProblem,
  type PayrollEmployeeRow,
} from "@biometric/shared";
import { usePayrollEmployeeOptions, usePayrollMutations } from "../hooks/usePayroll";
import { usePayrollFormulas } from "../hooks/usePayrollFormulas";

interface StructureDialogProps {
  /** One person's row, or "many" to choose the people here. */
  target: PayrollEmployeeRow | "many" | null;
  canEdit: boolean;
  /** One's own record, which only a Company Admin changes. */
  own: boolean;
  onClose: () => void;
}

/** Which formulas apply to one person, or to several at once. */
export const StructureDialog: React.FC<StructureDialogProps> = ({ target, canEdit, own, onClose }) => {
  const { saveStructure } = usePayrollMutations();
  const formulas = usePayrollFormulas();
  const many = target === "many";
  const person = target === "many" ? null : target;
  const people = usePayrollEmployeeOptions(many);
  const [employeeIds, setEmployeeIds] = useState<string[]>([]);
  const [formulaIds, setFormulaIds] = useState<string[]>([]);

  useEffect(() => {
    setEmployeeIds(person ? [person.employeeId] : []);
    setFormulaIds(person?.formulaIds ?? []);
  }, [person, many]);

  const edits = canEdit && !own;
  const problem = structureProblem((formulas.data ?? []).filter((f) => formulaIds.includes(f.id)));
  const tooMany = employeeIds.length > MAX_STRUCTURE_PEOPLE ? `Choose at most ${MAX_STRUCTURE_PEOPLE} people at a time.` : null;
  const ready = employeeIds.length > 0 && !tooMany && !problem && Boolean(formulas.data);

  return (
    <FormDialog
      open={target !== null}
      onOpenChange={(open) => !open && onClose()}
      size="md"
      title={person ? `Formulas: ${person.name}` : "Set formulas for many"}
      description={
        many
          ? "Everyone you choose gets exactly the formulas ticked below, replacing the ones they have now."
          : "The formulas that apply to this person's pay."
      }
      onSubmit={
        edits
          ? (e) => {
              e.preventDefault();
              if (ready) saveStructure.mutate({ employeeIds, formulaIds }, { onSuccess: onClose });
            }
          : undefined
      }
      submitLabel="Save"
      isLoading={saveStructure.isPending}
      submitDisabled={!ready}
    >
      <div className="mt-4 space-y-4">
        {own && <p className="text-sm text-ink-3">This is your own record, so someone else has to change it.</p>}
        {many && (
          <FormField label={`Employees (${employeeIds.length} chosen)`} required error={tooMany ?? undefined}>
            <MultiSelect
              options={(people.data ?? []).map((p) => ({
                value: p.id,
                label: p.name,
                description: p.departmentName ? `${p.code}, ${p.departmentName}` : p.code,
              }))}
              value={employeeIds}
              onChange={setEmployeeIds}
              emptyText={people.isLoading ? "Loading..." : "Nobody to choose."}
            />
          </FormField>
        )}
        <FormField label="Formulas" error={problem ?? undefined}>
          <MultiSelect
            options={(formulas.data ?? []).map((f) => ({
              value: f.id,
              label: f.name,
              description: `${FORMULA_KIND_LABELS[f.kind]}, ${FORMULA_EFFECT_LABELS[f.effect].toLowerCase()}: ${f.expression}`,
            }))}
            value={formulaIds}
            onChange={setFormulaIds}
            disabled={!edits}
            className="max-h-56"
            emptyText={formulas.isLoading ? "Loading..." : "No formulas yet. Add them on the Formulas tab."}
          />
        </FormField>
      </div>
    </FormDialog>
  );
};
