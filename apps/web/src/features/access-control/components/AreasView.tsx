import React, { useMemo } from "react";
import { FormSection, Input, Select, type ColumnDef } from "@biometric/ui";
import { SetupListShell } from "@/features/gym-setup/components/SetupListShell";
import type { SetupViewProps } from "@/features/gym-setup/components/setup-view-props";
import { tr } from "@/i18n";
import { useAreas } from "../hooks/useAccessControl";
import type { AreaInput, AreaItem } from "../services/access-control.service";

interface Form {
  branchId: string;
  name: string;
  description: string;
  isActive: boolean;
}

const toInput = (f: Form): { input: AreaInput } | { error: string } => {
  if (!f.branchId) return { error: "Pick the branch." };
  if (!f.name.trim()) return { error: "Enter a name." };
  return { input: { branchId: f.branchId, name: f.name.trim(), description: f.description.trim() || null, isActive: f.isActive } };
};

/** Zones inside a branch (Main floor, Pool) that group doors and devices. */
export const AreasView: React.FC<SetupViewProps> = ({ can, branches }) => {
  const list = useAreas();
  const columns = useMemo<ColumnDef<AreaItem, unknown>[]>(
    () => [
      { accessorKey: "name", header: tr("Area"), cell: ({ row }) => <span className="font-medium text-ink">{row.original.name}</span> },
      { accessorKey: "branchName", header: tr("Branch") },
      { accessorKey: "description", header: tr("Description"), cell: ({ row }) => row.original.description ?? "" },
      { accessorKey: "doorsCount", header: tr("Doors") },
      { accessorKey: "devicesCount", header: tr("Devices") },
    ],
    []
  );
  return (
    <SetupListShell<AreaItem, Form>
      noun="area"
      items={list.items}
      isLoading={list.isLoading}
      columns={columns}
      searchText={(a) => `${a.branchName} ${a.description ?? ""}`}
      emptyForm={{ branchId: branches[0]?.id ?? "", name: "", description: "", isActive: true }}
      toForm={(a) => ({ branchId: a.branchId, name: a.name, description: a.description ?? "", isActive: a.isActive })}
      toInput={toInput}
      withActive={(a, isActive) => ({ branchId: a.branchId, name: a.name, description: a.description, isActive })}
      save={list.save as never}
      remove={list.remove}
      canCreate={can("areas", "create")}
      canUpdate={can("areas", "update")}
      canDelete={can("areas", "delete")}
      renderForm={(f, set) => (
        <FormSection>
          {branches.length > 1 && (
            <Select label={tr("Branch")} required value={f.branchId} onChange={(e) => set({ ...f, branchId: e.target.value })}>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </Select>
          )}
          <Input label={tr("Name")} required value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />
          <Input label={tr("Description")} value={f.description} onChange={(e) => set({ ...f, description: e.target.value })} />
        </FormSection>
      )}
    />
  );
};
