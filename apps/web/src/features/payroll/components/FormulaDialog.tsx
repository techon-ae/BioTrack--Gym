import React, { useEffect, useState } from "react";
import { Button, FormDialog, FormField, Input, Select } from "@biometric/ui";
import {
  FORMULA_EFFECTS,
  FORMULA_EFFECT_LABELS,
  FORMULA_KINDS,
  FORMULA_KIND_LABELS,
  MAX_FORMULA_LENGTH,
  MAX_FORMULA_NAME_LENGTH,
  formatAmount,
  formulaEffect,
  formulaVariables,
  leaveTypeLabel,
  tryFormula,
  type FormulaEffect,
  type FormulaKind,
  type PayrollFormula,
} from "@biometric/shared";
import { useLeaveTypes } from "../../leave/hooks/useLeave";
import { usePayrollFormulaMutations } from "../hooks/usePayrollFormulas";
import type { FormulaInput } from "../services/payroll.service";

interface FormulaDialogProps {
  formula: PayrollFormula | "new" | null;
  onClose: () => void;
}

const EMPTY = { name: "", kind: "OVERTIME" as FormulaKind, effect: "SUBTRACT" as FormulaEffect, leaveType: "", expression: "", remarks: "" };
const SYMBOLS = ["+", "-", "*", "/", "(", ")", "<", ">"];

/** Adds or changes one formula, checking it while it is typed. */
export const FormulaDialog: React.FC<FormulaDialogProps> = ({ formula, onClose }) => {
  const { save } = usePayrollFormulaMutations();
  const leaveTypes = useLeaveTypes();
  const [form, setForm] = useState(EMPTY);
  const saved = formula === "new" ? null : formula;

  useEffect(() => {
    setForm(
      saved
        ? {
            name: saved.name,
            kind: saved.kind,
            effect: saved.effect,
            leaveType: saved.leaveType ?? "",
            expression: saved.expression,
            remarks: saved.remarks ?? "",
          }
        : EMPTY
    );
  }, [saved, formula]);

  const leave = form.kind === "LEAVE";
  const tried = form.expression.trim() ? tryFormula(form.expression, form.kind) : null;
  const ready = Boolean(form.name.trim() && tried?.ok && (!leave || form.leaveType));
  const types = saved?.leaveType && !leaveTypes.active.includes(saved.leaveType) ? [...leaveTypes.active, saved.leaveType] : leaveTypes.active;
  const append = (text: string) => setForm((f) => ({ ...f, expression: f.expression ? `${f.expression.trimEnd()} ${text}` : text }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const input: FormulaInput = {
      name: form.name.trim(),
      kind: form.kind,
      effect: formulaEffect(form.kind, form.effect),
      leaveType: leave ? form.leaveType : undefined,
      expression: form.expression.trim(),
      remarks: form.remarks.trim() || undefined,
    };
    save.mutate({ id: saved?.id, input }, { onSuccess: onClose });
  };

  return (
    <FormDialog
      open={formula !== null}
      onOpenChange={(open) => !open && onClose()}
      size="md"
      title={saved ? "Edit formula" : "Add formula"}
      description="Use the variables below with + - * /, brackets, comparisons, min( ) and max( )."
      onSubmit={submit}
      submitLabel="Save"
      isLoading={save.isPending}
      submitDisabled={!ready}
    >
      <div className="mt-4 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Name" htmlFor="formula-name" required>
            <Input id="formula-name" value={form.name} maxLength={MAX_FORMULA_NAME_LENGTH} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </FormField>
          <FormField label="Type" htmlFor="formula-kind" required>
            <Select id="formula-kind" value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as FormulaKind }))}>
              {FORMULA_KINDS.map((k) => (
                <option key={k} value={k}>
                  {FORMULA_KIND_LABELS[k]}
                </option>
              ))}
            </Select>
          </FormField>
          {leave && (
            <>
              <FormField label="Leave type" htmlFor="formula-leave" required>
                <Select id="formula-leave" value={form.leaveType} onChange={(e) => setForm((f) => ({ ...f, leaveType: e.target.value }))}>
                  <option value="">Choose...</option>
                  {types.map((t) => (
                    <option key={t} value={t}>
                      {leaveTypeLabel(t)}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Effect" htmlFor="formula-effect" required>
                <Select id="formula-effect" value={form.effect} onChange={(e) => setForm((f) => ({ ...f, effect: e.target.value as FormulaEffect }))}>
                  {FORMULA_EFFECTS.map((x) => (
                    <option key={x} value={x}>
                      {FORMULA_EFFECT_LABELS[x]}
                    </option>
                  ))}
                </Select>
              </FormField>
            </>
          )}
        </div>
        <FormField
          label="Formula"
          htmlFor="formula-expression"
          required
          error={tried && !tried.ok ? tried.error : undefined}
          hint={tried?.ok ? `Works. With sample figures it gives ${formatAmount(tried.value.toFixed(2))}.` : undefined}
        >
          <Input
            id="formula-expression"
            value={form.expression}
            maxLength={MAX_FORMULA_LENGTH}
            autoComplete="off"
            spellCheck={false}
            placeholder="e.g. basic_salary / required_hours * ot1_hours * 1.25"
            className="font-mono"
            onChange={(e) => setForm((f) => ({ ...f, expression: e.target.value }))}
          />
        </FormField>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {SYMBOLS.map((s) => (
              <Button key={s} type="button" size="sm" variant="outline" onClick={() => append(s)}>
                {s}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {formulaVariables(form.kind).map((v) => (
              <Button key={v.name} type="button" size="sm" variant="outline" title={`${v.name} (sample ${v.sample})`} onClick={() => append(v.name)}>
                {v.label}
              </Button>
            ))}
          </div>
        </div>
        <FormField label="Remarks" htmlFor="formula-remarks">
          <Input id="formula-remarks" value={form.remarks} maxLength={200} onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))} />
        </FormField>
      </div>
    </FormDialog>
  );
};
