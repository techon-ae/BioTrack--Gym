import React, { useMemo } from "react";
import { FormSection, Input, type ColumnDef } from "@biometric/ui";
import { useSetupList } from "../hooks/useSetupList";
import type { PlanCategoryInput, PlanCategoryItem } from "../services/gym-setup.service";
import { SetupListShell } from "./SetupListShell";
import type { SetupViewProps } from "./setup-view-props";

interface CategoryForm {
  name: string;
  description: string;
  isActive: boolean;
}

const toForm = (c: PlanCategoryItem): CategoryForm => ({ name: c.name, description: c.description ?? "", isActive: c.isActive });

function toInput(f: CategoryForm): { input: PlanCategoryInput } | { error: string } {
  if (!f.name.trim()) return { error: "Enter a name." };
  return { input: { name: f.name.trim(), description: f.description.trim() || null, isActive: f.isActive } };
}

/** Plan groups (subscription categories) such as "Gym" or "Swimming". */
export const PlanCategoriesView: React.FC<SetupViewProps> = ({ can }) => {
  const list = useSetupList("categories");
  const columns = useMemo<ColumnDef<PlanCategoryItem, unknown>[]>(
    () => [
      { accessorKey: "name", header: "Group", cell: ({ row }) => <span className="font-medium text-ink">{row.original.name}</span> },
      { accessorKey: "description", header: "Description", cell: ({ row }) => row.original.description ?? "" },
      { accessorKey: "plansCount", header: "Plans" },
    ],
    []
  );

  return (
    <SetupListShell<PlanCategoryItem, CategoryForm>
      noun="plan group"
      items={list.items}
      isLoading={list.isLoading}
      columns={columns}
      searchText={(c) => c.description ?? ""}
      emptyForm={{ name: "", description: "", isActive: true }}
      toForm={toForm}
      toInput={toInput}
      withActive={(c, isActive) => ({ name: c.name, description: c.description, isActive })}
      save={list.save as never}
      remove={list.remove}
      canCreate={can("subscription_plans", "create")}
      canUpdate={can("subscription_plans", "update")}
      canDelete={can("subscription_plans", "delete")}
      renderForm={(f, set) => (
        <FormSection>
          <Input label="Name" required value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />
          <Input label="Description" value={f.description} onChange={(e) => set({ ...f, description: e.target.value })} />
        </FormSection>
      )}
    />
  );
};
