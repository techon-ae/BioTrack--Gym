import React, { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, PowerOff } from "lucide-react";
import { Avatar, ConfirmDialog, DataTable, FormDialog, FormField, Input, MultiDropdown, RowMenu, toast, type ColumnDef, type RowMenuItem } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { organizationApi, type BranchItem, type DepartmentItem, type DesignationItem } from "../services/organization.service";
import { organizationKeys } from "../hooks/useOrganization";

interface DesignationsViewProps {
  designations: DesignationItem[];
  /** Can edit and deactivate designations. */
  canUpdate?: boolean;
  /** For the edit form: where a designation can be used. */
  branches?: BranchItem[];
  departments?: DepartmentItem[];
}

const count = (n: number, one: string, many: string) => (n === 0 ? <span className="text-ink-3">None</span> : `${n} ${n === 1 ? one : many}`);

/** Job titles and where they can be used. A title is switched off, never deleted. */
export const DesignationsView: React.FC<DesignationsViewProps> = ({ designations, canUpdate = false, branches = [], departments = [] }) => {
  const queryClient = useQueryClient();
  const [deactivating, setDeactivating] = useState<DesignationItem | null>(null);
  const [editing, setEditing] = useState<DesignationItem | null>(null);
  const [form, setForm] = useState({ name: "", departmentIds: [] as string[], branchIds: [] as string[] });

  const save = useMutation({
    mutationFn: ({ id, ...data }: { id: string; name?: string; departmentIds?: string[]; branchIds?: string[] }) => organizationApi.updateDesignation(id, data),
    onSuccess: (res) => {
      toast.success(res.message);
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: organizationKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, "Could not save the designation.")),
  });

  const deactivate = useMutation({
    mutationFn: (id: string) => organizationApi.deactivateDesignation(id),
    onSuccess: (res) => {
      toast.success(res.message);
      setDeactivating(null);
      queryClient.invalidateQueries({ queryKey: organizationKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, "Could not deactivate the designation.")),
  });

  const columns = useMemo<ColumnDef<DesignationItem>[]>(() => {
    const base: ColumnDef<DesignationItem>[] = [
      {
        accessorKey: "name",
        header: "Designation",
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <Avatar name={row.original.name} size="sm" />
            <span className="font-medium text-ink">{row.original.name}</span>
          </div>
        ),
      },
      {
        accessorKey: "departmentsCount",
        header: "Departments",
        cell: ({ row }) => <span className="text-ink-2">{count(row.original.departmentsCount, "department", "departments")}</span>,
      },
      {
        accessorKey: "branchesCount",
        header: "Branches",
        cell: ({ row }) => <span className="text-ink-2">{count(row.original.branchesCount, "branch", "branches")}</span>,
      },
      {
        accessorKey: "isActive",
        header: "Status",
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-2 text-sm text-ink-2">
            <span className={`h-2 w-2 rounded-full ${row.original.isActive ? "bg-emerald-500" : "bg-slate-300"}`} aria-hidden="true" />
            {row.original.isActive ? "Active" : "Inactive"}
          </span>
        ),
      },
    ];
    if (canUpdate) {
      base.push({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        cell: ({ row }) => {
          const d = row.original;
          const items: RowMenuItem[] = [
            {
              label: "Edit",
              icon: Pencil,
              onSelect: () => {
                setEditing(d);
                setForm({ name: d.name, departmentIds: d.departmentIds ?? [], branchIds: d.branchIds ?? [] });
              },
            },
          ];
          if (d.isActive) items.push({ label: "Deactivate", icon: PowerOff, tone: "danger", separated: true, onSelect: () => setDeactivating(d) });
          return (
            <div className="flex justify-end">
              <RowMenu label={`Actions for ${d.name}`} items={items} />
            </div>
          );
        },
      });
    }
    return base;
  }, [canUpdate]);

  return (
    <>
      <DataTable columns={columns} data={designations} pageSize={10} noun="designations" emptyMessage="No designations yet. Add one to get started." />

      <FormDialog
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
        size="md"
        title="Edit designation"
        description="Rename the job title, or change where it can be used. People who already have it keep it, so a place they use cannot be removed."
        onSubmit={(e) => {
          e.preventDefault();
          if (!editing || !form.name.trim()) return;
          if (form.departmentIds.length === 0 || form.branchIds.length === 0) {
            toast.error("Choose at least one branch and one department.");
            return;
          }
          save.mutate({ id: editing.id, name: form.name.trim(), departmentIds: form.departmentIds, branchIds: form.branchIds });
        }}
        submitLabel="Save changes"
        loadingLabel="Saving..."
        isLoading={save.isPending}
      >
        <div className="space-y-4">
          <FormField label="Designation name" htmlFor="edit-designation-name" required>
            <Input id="edit-designation-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus />
          </FormField>
          <FormField label="Usable branches" htmlFor="edit-designation-branches" required>
            <MultiDropdown
              id="edit-designation-branches"
              placeholder="Choose branches"
              aria-label="Branches that can use this designation"
              value={form.branchIds}
              onChange={(branchIds) => setForm({ ...form, branchIds })}
              options={branches.map((b) => ({ value: b.id, label: b.name }))}
            />
          </FormField>
          <FormField label="Usable departments" htmlFor="edit-designation-departments" required>
            <MultiDropdown
              id="edit-designation-departments"
              placeholder="Choose departments"
              aria-label="Departments that can use this designation"
              value={form.departmentIds}
              onChange={(departmentIds) => setForm({ ...form, departmentIds })}
              options={departments.map((d) => ({ value: d.id, label: d.name, description: d.branchName }))}
            />
          </FormField>
        </div>
      </FormDialog>

      <ConfirmDialog
        open={Boolean(deactivating)}
        onOpenChange={(o) => !o && setDeactivating(null)}
        title="Deactivate designation?"
        description={
          <>
            <strong className="text-ink">{deactivating?.name}</strong> stops being offered for new employees. People who already have it keep it.
          </>
        }
        confirmLabel="Deactivate"
        isLoading={deactivate.isPending}
        onConfirm={() => deactivating && deactivate.mutate(deactivating.id)}
      />
    </>
  );
};
