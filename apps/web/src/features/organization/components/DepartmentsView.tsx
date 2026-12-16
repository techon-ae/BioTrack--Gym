import React, { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, Pencil, Plus, PowerOff } from "lucide-react";
import { Avatar, Button, ConfirmDialog, DataTable, FilterBar, FilterSelect, FormDialog, FormField, Input, RowMenu, SearchField, Select, toast, type ColumnDef, type RowMenuItem } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { organizationApi, type BranchItem, type DepartmentItem } from "../services/organization.service";
import { organizationKeys } from "../hooks/useOrganization";
import { tr } from "@/i18n";

interface DepartmentsViewProps {
  departments: DepartmentItem[];
  /** Can edit and deactivate departments. */
  canUpdate?: boolean;
  /** Branches a department can be moved to. */
  branches?: BranchItem[];
  /** Opens the add form; left out when the person may not add. */
  onAdd?: () => void;
}

/** The departments of each branch: rename one, or switch it off (it is never deleted). */
export const DepartmentsView: React.FC<DepartmentsViewProps> = ({ onAdd, departments, canUpdate = false, branches = [] }) => {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<DepartmentItem | null>(null);
  const [name, setName] = useState("");
  const [branchId, setBranchId] = useState("");
  const [deactivating, setDeactivating] = useState<DepartmentItem | null>(null);

  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return departments.filter(
      (d) =>
        (branchFilter === "ALL" || d.branchId === branchFilter) &&
        (status === "ALL" || (status === "ACTIVE") === d.isActive) &&
        (!q || d.name.toLowerCase().includes(q) || d.branchName.toLowerCase().includes(q))
    );
  }, [departments, search, branchFilter, status]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: organizationKeys.all });

  const rename = useMutation({
    mutationFn: ({ id, ...data }: { id: string; name?: string; branchId?: string }) => organizationApi.updateDepartment(id, data),
    onSuccess: (res) => {
      toast.success(res.message);
      setEditing(null);
      refresh();
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not save the department."))),
  });
  const deactivate = useMutation({
    mutationFn: (id: string) => organizationApi.deactivateDepartment(id),
    onSuccess: (res) => {
      toast.success(res.message);
      setDeactivating(null);
      refresh();
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not deactivate the department."))),
  });

  const columns = useMemo<ColumnDef<DepartmentItem>[]>(() => {
    const base: ColumnDef<DepartmentItem>[] = [
      {
        accessorKey: "name",
        header: tr("Department"),
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <Avatar name={row.original.name} size="sm" />
            <span className="font-medium text-ink">{row.original.name}</span>
          </div>
        ),
      },
      {
        accessorKey: "branchName",
        header: tr("Branch"),
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1.5 text-ink-2">
            <Building2 className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
            {row.original.branchName}
          </span>
        ),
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
                setName(d.name);
                setBranchId(d.branchId);
              },
            },
          ];
          if (d.isActive) items.push({ label: tr("Deactivate"), icon: PowerOff, tone: "danger", separated: true, onSelect: () => setDeactivating(d) });
          return (
            <div className="flex justify-end">
              <RowMenu items={items} label={tr("Actions for {name}", { name: d.name })} />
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
            <SearchField value={search} onValueChange={setSearch} placeholder={tr("Search departments...")} />
            {onAdd && (
          <Button variant="primary" className="gap-1.5" onClick={onAdd}>
            <Plus className="w-3.5 h-3.5" />
            {tr("Add department")}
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
        <FilterSelect label={tr("Status")} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="ALL">{tr("All statuses")}</option>
          <option value="ACTIVE">{tr("Active")}</option>
          <option value="INACTIVE">{tr("Inactive")}</option>
        </FilterSelect>
      </FilterBar>
      <DataTable columns={columns} data={visible} pageSize={10} noun="departments" emptyMessage={departments.length ? tr("No departments match the filters.") : tr("No departments yet. Add one to get started.")} />

      <FormDialog
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
        size="sm"
        title={tr("Edit department")}
        description={tr("Each branch can have one department of each name.")}
        onSubmit={(e) => {
          e.preventDefault();
          if (!editing || !name.trim()) return;
          // Only what changed is sent.
          rename.mutate({
            id: editing.id,
            ...(name.trim() !== editing.name ? { name: name.trim() } : {}),
            ...(branchId && branchId !== editing.branchId ? { branchId } : {}),
          });
        }}
        submitLabel={tr("Save changes")}
        loadingLabel={tr("Saving...")}
        isLoading={rename.isPending}
      >
        <div className="space-y-4">
          <FormField label={tr("Department name")} htmlFor="edit-department-name" required>
            <Input id="edit-department-name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
          </FormField>
          <FormField label={tr("Branch")} htmlFor="edit-department-branch" hint={tr("A department can move to another branch only while it has no members.")}>
            <Select id="edit-department-branch" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              {branches
                .filter((b) => b.isActive || b.id === editing?.branchId)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </Select>
          </FormField>
        </div>
      </FormDialog>

      <ConfirmDialog
        open={Boolean(deactivating)}
        onOpenChange={(o) => !o && setDeactivating(null)}
        title={tr("Deactivate department?")}
        description={
          <>
            <strong className="text-ink">{deactivating?.name}</strong>{" " + tr("stops being offered for new members. People already in it, and their history, stay as they are.")}
          </>
        }
        confirmLabel={tr("Deactivate")}
        isLoading={deactivate.isPending}
        onConfirm={() => deactivating && deactivate.mutate(deactivating.id)}
      />
    </>
  );
};
