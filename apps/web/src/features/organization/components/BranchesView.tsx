import React, { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MapPin, Pencil, PowerOff } from "lucide-react";
import { Avatar, ConfirmDialog, DataTable, FilterBar, FilterSelect, FormDialog, FormField, Input, RowMenu, SearchField, toast, type ColumnDef, type RowMenuItem } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { organizationApi, type BranchItem } from "../services/organization.service";
import { organizationKeys } from "../hooks/useOrganization";
import { useAuth } from "../../auth/hooks/useAuth";
import { BranchAreaDialog } from "./BranchAreaDialog";

interface BranchesViewProps {
  branches: BranchItem[];
  /** Can change branches: rename, set the app's punching area and deactivate. */
  canEdit?: boolean;
}

/** The company's locations: time zone, headcount and where people may clock in from the app. */
export const BranchesView: React.FC<BranchesViewProps> = ({ branches, canEdit = false }) => {
  const queryClient = useQueryClient();
  const hasApp = Boolean(useAuth().user?.mobileApp);
  const [editingArea, setEditingArea] = useState<BranchItem | null>(null);
  const [deactivating, setDeactivating] = useState<BranchItem | null>(null);
  const [editing, setEditing] = useState<BranchItem | null>(null);
  const [name, setName] = useState("");

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branches.filter(
      (b) =>
        (status === "ALL" || (status === "ACTIVE") === b.isActive) &&
        (!q || b.name.toLowerCase().includes(q) || b.timezone.toLowerCase().includes(q))
    );
  }, [branches, search, status]);

  const rename = useMutation({
    mutationFn: ({ id, name: next }: { id: string; name: string }) => organizationApi.updateBranch(id, { name: next }),
    onSuccess: (res) => {
      toast.success(res.message);
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: organizationKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, "Could not save the branch.")),
  });

  const deactivate = useMutation({
    mutationFn: (id: string) => organizationApi.deactivateBranch(id),
    onSuccess: (res) => {
      toast.success(res.message);
      setDeactivating(null);
      queryClient.invalidateQueries({ queryKey: organizationKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, "Could not deactivate the branch.")),
  });

  const columns = useMemo<ColumnDef<BranchItem>[]>(() => {
    const base: ColumnDef<BranchItem>[] = [
      {
        accessorKey: "name",
        header: "Branch",
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <Avatar name={row.original.name} size="sm" />
            <span className="font-medium text-ink">{row.original.name}</span>
          </div>
        ),
      },
      {
        accessorKey: "timezone",
        header: "Time zone",
        cell: ({ row }) => <span className="text-ink-2">{row.original.timezone}</span>,
      },
      {
        accessorKey: "employeeCount",
        header: "Employees",
        cell: ({ row }) => <span className="tabular-nums text-ink-2">{row.original.employeeCount ?? 0}</span>,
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
    if (hasApp) {
      base.push({
        id: "area",
        header: "Punching area (app)",
        cell: ({ row }) =>
          row.original.latitude != null ? (
            <span className="inline-flex items-center gap-1.5 text-sm text-ink-2">
              <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Set, {row.original.geofenceRadiusM} m
            </span>
          ) : (
            <span className="text-sm text-ink-3">Not set</span>
          ),
      });
    }
    if (canEdit) {
      base.push({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        cell: ({ row }) => {
          const b = row.original;
          const items: RowMenuItem[] = [
            {
              label: "Edit",
              icon: Pencil,
              onSelect: () => {
                setEditing(b);
                setName(b.name);
              },
            },
          ];
          if (hasApp) items.push({ label: b.latitude != null ? "Edit punching area" : "Set punching area", icon: MapPin, onSelect: () => setEditingArea(b) });
          if (b.isActive) items.push({ label: "Deactivate", icon: PowerOff, tone: "danger", separated: true, onSelect: () => setDeactivating(b) });
          return (
            <div className="flex justify-end">
              <RowMenu items={items} label={`Actions for ${b.name}`} />
            </div>
          );
        },
      });
    }
    return base;
  }, [canEdit, hasApp]);

  return (
    <>
      <FilterBar right={<SearchField value={search} onValueChange={setSearch} placeholder="Search branches..." />}>
        <FilterSelect label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </FilterSelect>
      </FilterBar>
      <DataTable columns={columns} data={visible} pageSize={10} noun="branches" emptyMessage={branches.length ? "No branches match the filters." : "No branches yet. Add one to get started."} />

      <FormDialog
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
        size="sm"
        title="Edit branch"
        description="The time zone is fixed: it decides how every punch of this branch is read."
        onSubmit={(e) => {
          e.preventDefault();
          if (editing && name.trim() && name.trim() !== editing.name) rename.mutate({ id: editing.id, name: name.trim() });
          else setEditing(null);
        }}
        submitLabel="Save changes"
        loadingLabel="Saving..."
        isLoading={rename.isPending}
      >
        <div className="space-y-4">
          <FormField label="Branch name" htmlFor="edit-branch-name" required>
            <Input id="edit-branch-name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
          </FormField>
          <FormField label="Time zone" htmlFor="edit-branch-tz">
            <Input id="edit-branch-tz" value={editing?.timezone ?? ""} disabled readOnly className="bg-slate-50" />
          </FormField>
        </div>
      </FormDialog>
      <BranchAreaDialog branch={editingArea} onClose={() => setEditingArea(null)} />
      <ConfirmDialog
        open={Boolean(deactivating)}
        onOpenChange={(o) => !o && setDeactivating(null)}
        title="Deactivate branch?"
        description={
          <>
            <strong className="text-ink">{deactivating?.name}</strong> is switched off. Its employees, devices and history stay as they are.
          </>
        }
        confirmLabel="Deactivate"
        isLoading={deactivate.isPending}
        onConfirm={() => deactivating && deactivate.mutate(deactivating.id)}
      />
    </>
  );
};
