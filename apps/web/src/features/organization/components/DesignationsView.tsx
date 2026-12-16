import React, { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, PowerOff } from "lucide-react";
import { Avatar, Button, ConfirmDialog, DataTable, FilterBar, FilterSelect, FormDialog, FormField, Input, MultiDropdown, RowMenu, SearchField, toast, type ColumnDef, type RowMenuItem } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { organizationApi, type BranchItem, type DepartmentItem, type DesignationItem } from "../services/organization.service";
import { organizationKeys } from "../hooks/useOrganization";
import { tr } from "@/i18n";

interface DesignationsViewProps {
  designations: DesignationItem[];
  /** Can edit and deactivate designations. */
  canUpdate?: boolean;
  /** For the edit form: where a designation can be used. */
  branches?: BranchItem[];
  departments?: DepartmentItem[];
  /** Opens the add form; left out when the person may not add. */
  onAdd?: () => void;
}

const count = (n: number, one: string, many: string) => (n === 0 ? <span className="text-ink-3">{tr("None")}</span> : `${n} ${n === 1 ? one : many}`);

/** Job titles and where they can be used. A title is switched off, never deleted. */
export const DesignationsView: React.FC<DesignationsViewProps> = ({ onAdd, designations, canUpdate = false, branches = [], departments = [] }) => {
  const queryClient = useQueryClient();
  const [deactivating, setDeactivating] = useState<DesignationItem | null>(null);
  const [editing, setEditing] = useState<DesignationItem | null>(null);
  const [form, setForm] = useState({ name: "", departmentIds: [] as string[], branchIds: [] as string[] });

  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("ALL");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return designations.filter(
      (d) =>
        (branchFilter === "ALL" || (d.branchIds ?? []).includes(branchFilter)) &&
        (departmentFilter === "ALL" || (d.departmentIds ?? []).includes(departmentFilter)) &&
        (status === "ALL" || (status === "ACTIVE") === d.isActive) &&
        (!q || d.name.toLowerCase().includes(q))
    );
  }, [designations, search, branchFilter, departmentFilter, status]);

  const save = useMutation({
    mutationFn: ({ id, ...data }: { id: string; name?: string; departmentIds?: string[]; branchIds?: string[] }) => organizationApi.updateDesignation(id, data),
    onSuccess: (res) => {
      toast.success(res.message);
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: organizationKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not save the designation."))),
  });

  const deactivate = useMutation({
    mutationFn: (id: string) => organizationApi.deactivateDesignation(id),
    onSuccess: (res) => {
      toast.success(res.message);
      setDeactivating(null);
      queryClient.invalidateQueries({ queryKey: organizationKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not deactivate the designation."))),
  });

  const columns = useMemo<ColumnDef<DesignationItem>[]>(() => {
    const base: ColumnDef<DesignationItem>[] = [
      {
        accessorKey: "name",
        header: tr("Designation"),
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <Avatar name={row.original.name} size="sm" />
            <span className="font-medium text-ink">{row.original.name}</span>
          </div>
        ),
      },
      {
        accessorKey: "departmentsCount",
        header: tr("Departments"),
        cell: ({ row }) => <span className="text-ink-2">{count(row.original.departmentsCount, "department", "departments")}</span>,
      },
      {
        accessorKey: "branchesCount",
        header: tr("Branches"),
        cell: ({ row }) => <span className="text-ink-2">{count(row.original.branchesCount, "branch", "branches")}</span>,
      },
      {
        accessorKey: "isActive",
        header: tr("Status"),
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-2 text-sm text-ink-2">
            <span className={`h-2 w-2 rounded-full ${row.original.isActive ? "bg-emerald-500" : "bg-slate-300"}`} aria-hidden="true" />
            {row.original.isActive ? tr("Active") : tr("Inactive")}
          </span>
        ),
      },
    ];
    if (canUpdate) {
      base.push({
        id: "actions",
        header: () => <span className="sr-only">{tr("Actions")}</span>,
        enableSorting: false,
        cell: ({ row }) => {
          const d = row.original;
          const items: RowMenuItem[] = [
            {
              label: tr("Edit"),
              icon: Pencil,
              onSelect: () => {
                setEditing(d);
                setForm({ name: d.name, departmentIds: d.departmentIds ?? [], branchIds: d.branchIds ?? [] });
              },
            },
          ];
          if (d.isActive) items.push({ label: tr("Deactivate"), icon: PowerOff, tone: "danger", separated: true, onSelect: () => setDeactivating(d) });
          return (
            <div className="flex justify-end">
              <RowMenu label={tr("Actions for {name}", { name: d.name })} items={items} />
            </div>
          );
        },
      });
    }
    return base;
  }, [canUpdate]);

  return (
    <>
      <FilterBar right={
          <>
            <SearchField value={search} onValueChange={setSearch} placeholder={tr("Search designations...")} />
            {onAdd && (
          <Button variant="primary" className="gap-1.5" onClick={onAdd}>
            <Plus className="w-3.5 h-3.5" />
            {tr("Add designation")}
          </Button>
        )}
          </>
        }>
        <FilterSelect label={tr("Branch")} value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
          <option value="ALL">{tr("All branches")}</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label={tr("Department")} value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)}>
          <option value="ALL">{tr("All departments")}</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.branchName})
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label={tr("Status")} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="ALL">{tr("All statuses")}</option>
          <option value="ACTIVE">{tr("Active")}</option>
          <option value="INACTIVE">{tr("Inactive")}</option>
        </FilterSelect>
      </FilterBar>
      <DataTable columns={columns} data={visible} pageSize={10} noun="designations" emptyMessage={designations.length ? tr("No designations match the filters.") : tr("No designations yet. Add one to get started.")} />

      <FormDialog
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
        size="md"
        title={tr("Edit designation")}
        description={tr("Rename the job title, or change where it can be used. People who already have it keep it, so a place they use cannot be removed.")}
        onSubmit={(e) => {
          e.preventDefault();
          if (!editing || !form.name.trim()) return;
          if (form.departmentIds.length === 0 || form.branchIds.length === 0) {
            toast.error(tr("Choose at least one branch and one department."));
            return;
          }
          save.mutate({ id: editing.id, name: form.name.trim(), departmentIds: form.departmentIds, branchIds: form.branchIds });
        }}
        submitLabel={tr("Save changes")}
        loadingLabel={tr("Saving...")}
        isLoading={save.isPending}
      >
        <div className="space-y-4">
          <FormField label={tr("Designation name")} htmlFor="edit-designation-name" required>
            <Input id="edit-designation-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus />
          </FormField>
          <FormField label={tr("Usable branches")} htmlFor="edit-designation-branches" required>
            <MultiDropdown
              id="edit-designation-branches"
              placeholder={tr("Choose branches")}
              aria-label={tr("Branches that can use this designation")}
              value={form.branchIds}
              onChange={(branchIds) => setForm({ ...form, branchIds })}
              options={branches.map((b) => ({ value: b.id, label: b.name }))}
            />
          </FormField>
          <FormField label={tr("Usable departments")} htmlFor="edit-designation-departments" required>
            <MultiDropdown
              id="edit-designation-departments"
              placeholder={tr("Choose departments")}
              aria-label={tr("Departments that can use this designation")}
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
        title={tr("Deactivate designation?")}
        description={
          <>
            <strong className="text-ink">{deactivating?.name}</strong>{" " + tr("stops being offered for new members. People who already have it keep it.")}
          </>
        }
        confirmLabel={tr("Deactivate")}
        isLoading={deactivate.isPending}
        onConfirm={() => deactivating && deactivate.mutate(deactivating.id)}
      />
    </>
  );
};
