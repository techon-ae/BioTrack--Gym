import React, { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, Pencil, PowerOff } from "lucide-react";
import { Avatar, ConfirmDialog, DataTable, FilterBar, FilterSelect, FormDialog, FormField, Input, RowMenu, SearchField, Select, toast, type ColumnDef, type RowMenuItem } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { organizationApi, type BranchItem, type DepartmentItem } from "../services/organization.service";
import { organizationKeys } from "../hooks/useOrganization";

interface DepartmentsViewProps {
  departments: DepartmentItem[];
  /** Can edit and deactivate departments. */
  canUpdate?: boolean;
  /** Branches a department can be moved to. */
  branches?: BranchItem[];
}

/** The departments of each branch: rename one, or switch it off (it is never deleted). */
export const DepartmentsView: React.FC<DepartmentsViewProps> = ({ departments, canUpdate = false, branches = [] }) => {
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
    onError: (err) => toast.error(errorMessage(err, "Could not save the department.")),
  });
  const deactivate = useMutation({
    mutationFn: (id: string) => organizationApi.deactivateDepartment(id),
    onSuccess: (res) => {
      toast.success(res.message);
      setDeactivating(null);
      refresh();
    },
    onError: (err) => toast.error(errorMessage(err, "Could not deactivate the department.")),
  });

  const columns = useMemo<ColumnDef<DepartmentItem>[]>(() => {
    const base: ColumnDef<DepartmentItem>[] = [
      {
        accessorKey: "name",
        header: "Department",
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <Avatar name={row.original.name} size="sm" />
            <span className="font-medium text-ink">{row.original.name}</span>
          </div>
        ),
      },
      {
        accessorKey: "branchName",
        header: "Branch",
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1.5 text-ink-2">
            <Building2 className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
            {row.original.branchName}
          </span>
        ),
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
                setName(d.name);
                setBranchId(d.branchId);
              },
            },
          ];
          if (d.isActive) items.push({ label: "Deactivate", icon: PowerOff, tone: "danger", separated: true, onSelect: () => setDeactivating(d) });
          return (
            <div className="flex justify-end">
              <RowMenu items={items} label={`Actions for ${d.name}`} />
            </div>
          );
        },
      });
    }
    return base;
  }, [canUpdate]);

  return (
    <>
      <FilterBar right={<SearchField value={search} onValueChange={setSearch} placeholder="Search departments..." />}>
        <FilterSelect label="Branch" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
          <option value="ALL">All branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </FilterSelect>
      </FilterBar>
      <DataTable columns={columns} data={visible} pageSize={10} noun="departments" emptyMessage={departments.length ? "No departments match the filters." : "No departments yet. Add one to get started."} />

      <FormDialog
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
        size="sm"
        title="Edit department"
        description="Each branch can have one department of each name."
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
        submitLabel="Save changes"
        loadingLabel="Saving..."
        isLoading={rename.isPending}
      >
        <div className="space-y-4">
          <FormField label="Department name" htmlFor="edit-department-name" required>
            <Input id="edit-department-name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
          </FormField>
          <FormField label="Branch" htmlFor="edit-department-branch" hint="A department can move to another branch only while it has no employees.">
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
        title="Deactivate department?"
        description={
          <>
            <strong className="text-ink">{deactivating?.name}</strong> stops being offered for new employees. People already in it, and their history, stay as they are.
          </>
        }
        confirmLabel="Deactivate"
        isLoading={deactivate.isPending}
        onConfirm={() => deactivating && deactivate.mutate(deactivating.id)}
      />
    </>
  );
};
