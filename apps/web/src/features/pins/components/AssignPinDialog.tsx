import React, { useEffect, useState } from "react";
import { Combobox, FormDialog, FormField, FormSection } from "@biometric/ui";
import type { UnknownPin } from "@biometric/shared";
import { useDebounced, usePinList, usePinMutations } from "../hooks/usePins";
import { PinText } from "./parts";

interface AssignPinDialogProps {
  target: UnknownPin | null;
  onClose: () => void;
}

/** Give a PIN the machines know (but the software does not) to an employee. */
export const AssignPinDialog: React.FC<AssignPinDialogProps> = ({ target, onClose }) => {
  const open = target !== null;
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<{ id: string; label: string }>({ id: "", label: "" });
  const search = useDebounced(text.trim());
  const people = usePinList({ search: search || null, page: 1, pageSize: 20 }, open);
  const { assign } = usePinMutations();

  useEffect(() => {
    if (open) {
      setText("");
      setPicked({ id: "", label: "" });
    }
  }, [open, target?.pin]);

  const options = (people.data?.items ?? []).map((p) => ({
    value: p.employeeId,
    label: p.employeeName,
    description: `${p.employeeCode}, now PIN ${p.pin}${p.branchName ? `, ${p.branchName}` : ""}`,
  }));
  const pickedRow = people.data?.items.find((p) => p.employeeId === picked.id);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || !picked.id) return;
    assign.mutate({ employeeId: picked.id, pin: target.pin }, { onSuccess: onClose });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title="Give this PIN to an employee"
      description={
        target ? (
          <>
            {target.deviceName ?? "A machine"} sent <PinText pin={target.pin} className="text-xs" /> {target.punches} time
            {target.punches === 1 ? "" : "s"}, but nobody here has that PIN. Pick who it is.
          </>
        ) : null
      }
      onSubmit={submit}
      submitLabel="Give PIN"
      isLoading={assign.isPending}
      submitDisabled={!picked.id}
    >
      <FormSection columns={1}>
        <FormField label="Employee" htmlFor="assign-employee" required>
          <Combobox
            id="assign-employee"
            options={options}
            value={picked.id}
            selectedLabel={picked.label}
            onChange={(id, option) => setPicked({ id, label: option?.label ?? "" })}
            onSearchChange={setText}
            isLoading={people.isFetching}
            placeholder="Search by name, code or PIN..."
            emptyText="No one you can see matches."
          />
        </FormField>
        {pickedRow && (
          <p className="text-xs leading-relaxed text-slate-500">
            {pickedRow.employeeName} will change from PIN {pickedRow.pin} to PIN {target?.pin}. Their earlier punches with PIN {target?.pin} will
            count for them, and those days are worked out again.
          </p>
        )}
      </FormSection>
    </FormDialog>
  );
};
