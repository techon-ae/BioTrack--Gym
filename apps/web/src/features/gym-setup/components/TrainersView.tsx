import React, { useMemo } from "react";
import { FormField, FormSection, Input, Select, Textarea, type ColumnDef } from "@biometric/ui";
import { useSetupList } from "../hooks/useSetupList";
import type { TrainerInput, TrainerItem } from "../services/gym-setup.service";
import { SetupListShell } from "./SetupListShell";
import type { SetupViewProps } from "./setup-view-props";
import { tr } from "@/i18n";

interface TrainerForm {
  name: string;
  mobile: string;
  email: string;
  branchId: string;
  notes: string;
  isActive: boolean;
}

const toForm = (t: TrainerItem): TrainerForm => ({
  name: t.name,
  mobile: t.mobile ?? "",
  email: t.email ?? "",
  branchId: t.branchId ?? "",
  notes: t.notes ?? "",
  isActive: t.isActive,
});

function toInput(f: TrainerForm): { input: TrainerInput } | { error: string } {
  if (!f.name.trim()) return { error: "Enter a name." };
  return {
    input: {
      name: f.name.trim(),
      mobile: f.mobile.trim() || null,
      email: f.email.trim() || null,
      branchId: f.branchId || null,
      notes: f.notes.trim() || null,
      isActive: f.isActive,
    },
  };
}

/** The coaches named on memberships. They are a plain list: a trainer needs no login. */
export const TrainersView: React.FC<SetupViewProps> = ({ can, branches }) => {
  const list = useSetupList("trainers");
  const columns = useMemo<ColumnDef<TrainerItem, unknown>[]>(
    () => [
      { accessorKey: "name", header: tr("Trainer"), cell: ({ row }) => <span className="font-medium text-ink">{row.original.name}</span> },
      { accessorKey: "mobile", header: tr("Mobile"), cell: ({ row }) => row.original.mobile ?? "" },
      { accessorKey: "email", header: tr("Email"), cell: ({ row }) => row.original.email ?? "" },
      { id: "branch", header: tr("Branch"), cell: ({ row }) => row.original.branchName ?? tr("All branches") },
      { accessorKey: "membershipsCount", header: tr("Memberships") },
    ],
    []
  );

  return (
    <SetupListShell<TrainerItem, TrainerForm>
      noun="trainer"
      items={list.items}
      isLoading={list.isLoading}
      columns={columns}
      searchText={(t) => `${t.mobile ?? ""} ${t.email ?? ""}`}
      emptyForm={{ name: "", mobile: "", email: "", branchId: "", notes: "", isActive: true }}
      toForm={toForm}
      toInput={toInput}
      withActive={(t, isActive) => ({ name: t.name, mobile: t.mobile, email: t.email, branchId: t.branchId, notes: t.notes, isActive })}
      save={list.save as never}
      remove={list.remove}
      canCreate={can("trainers", "create")}
      canUpdate={can("trainers", "update")}
      canDelete={can("trainers", "delete")}
      renderForm={(f, set) => (
        <FormSection>
          <Input label={tr("Name")} required value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />
          <Input label={tr("Mobile")} value={f.mobile} onChange={(e) => set({ ...f, mobile: e.target.value })} />
          <Input label={tr("Email")} type="email" value={f.email} onChange={(e) => set({ ...f, email: e.target.value })} />
          {branches.length > 1 && (
            <Select label={tr("Branch")} value={f.branchId} onChange={(e) => set({ ...f, branchId: e.target.value })}>
              <option value="">{tr("All branches")}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          )}
          <div className="sm:col-span-2">
            <FormField label={tr("Notes")} htmlFor="trainer-notes">
              <Textarea id="trainer-notes" rows={2} value={f.notes} onChange={(e) => set({ ...f, notes: e.target.value })} />
            </FormField>
          </div>
        </FormSection>
      )}
    />
  );
};
