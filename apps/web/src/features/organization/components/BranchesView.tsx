import React, { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, PowerOff } from "lucide-react";
import { Avatar, Button, ConfirmDialog, DataTable, FilterBar, FilterSelect, FormDialog, FormField, Input, RowMenu, SearchField, toast, type ColumnDef, type RowMenuItem } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { organizationApi, type BranchItem } from "../services/organization.service";
import { organizationKeys } from "../hooks/useOrganization";
import { tr } from "@/i18n";

interface BranchesViewProps {
  branches: BranchItem[];
  /** Can change branches: rename, set the app's punching area and deactivate. */
  canEdit?: boolean;
  /** Opens the add form; left out when the person may not add. */
  onAdd?: () => void;
}

/** The company's locations: time zone, headcount and where people may clock in from the app. */
export const BranchesView: React.FC<BranchesViewProps> = ({ onAdd, branches, canEdit = false }) => {
  const queryClient = useQueryClient();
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
    onError: (err) => toast.error(errorMessage(err, tr("Could not save the branch."))),
  });

  const deactivate = useMutation({
    mutationFn: (id: string) => organizationApi.deactivateBranch(id),
    onSuccess: (res) => {
      toast.success(res.message);
      setDeactivating(null);
      queryClient.invalidateQueries({ queryKey: organizationKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not deactivate the branch."))),
  });

  const columns = useMemo<ColumnDef<BranchItem>[]>(() => {
    const base: ColumnDef<BranchItem>[] = [
      {
        accessorKey: "name",
        header: tr("Branch"),
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <Avatar name={row.original.name} size="sm" />
            <span className="font-medium text-ink">{row.original.name}</span>
          </div>
        ),
      },
      {
        accessorKey: "timezone",
        header: tr("Time zone"),
        cell: ({ row }) => <span className="text-ink-2">{row.original.timezone}</span>,
      },
      {
        accessorKey: "memberCount",
        header: tr("Members"),
        cell: ({ row }) => <span className="tabular-nums text-ink-2">{row.original.memberCount ?? 0}</span>,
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
    if (canEdit) {
      base.push({
        id: "actions",
        header: () => <span className="sr-only">{tr("Actions")}</span>,
        enableSorting: false,
        cell: ({ row }) => {
          const b = row.original;
          const items: RowMenuItem[] = [
            {
              label: tr("Edit"),
              icon: Pencil,
              onSelect: () => {
                setEditing(b);
                setName(b.name);
              },
            },
          ];
          if (b.isActive) items.push({ label: tr("Deactivate"), icon: PowerOff, tone: "danger", separated: true, onSelect: () => setDeactivating(b) });
          return (
            <div className="flex justify-end">
              <RowMenu items={items} label={tr("Actions for {name}", { name: b.name })} />
            </div>
          );
        },
      });
    }
    return base;
  }, [canEdit]);

  return (
    <>
      <FilterBar right={
          <>
            <SearchField value={search} onValueChange={setSearch} placeholder={tr("Search branches...")} />
            {onAdd && (
          <Button variant="primary" className="gap-1.5" onClick={onAdd}>
            <Plus className="w-3.5 h-3.5" />
            {tr("Add branch")}
          </Button>
        )}
          </>
        }>
        <FilterSelect label={tr("Status")} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="ALL">{tr("All statuses")}</option>
          <option value="ACTIVE">{tr("Active")}</option>
          <option value="INACTIVE">{tr("Inactive")}</option>
        </FilterSelect>
      </FilterBar>
      <DataTable columns={columns} data={visible} pageSize={10} noun="branches" emptyMessage={branches.length ? tr("No branches match the filters.") : tr("No branches yet. Add one to get started.")} />

      <FormDialog
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
        size="sm"
        title={tr("Edit branch")}
        description={tr("The time zone is fixed: it decides how every punch of this branch is read.")}
        onSubmit={(e) => {
          e.preventDefault();
          if (editing && name.trim() && name.trim() !== editing.name) rename.mutate({ id: editing.id, name: name.trim() });
          else setEditing(null);
        }}
        submitLabel={tr("Save changes")}
        loadingLabel={tr("Saving...")}
        isLoading={rename.isPending}
      >
        <div className="space-y-4">
          <FormField label={tr("Branch name")} htmlFor="edit-branch-name" required>
            <Input id="edit-branch-name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
          </FormField>
          <FormField label={tr("Time zone")} htmlFor="edit-branch-tz">
            <Input id="edit-branch-tz" value={editing?.timezone ?? ""} disabled readOnly className="bg-slate-50" />
          </FormField>
        </div>
      </FormDialog>
      <ConfirmDialog
        open={Boolean(deactivating)}
        onOpenChange={(o) => !o && setDeactivating(null)}
        title={tr("Deactivate branch?")}
        description={
          <>
            <strong className="text-ink">{deactivating?.name}</strong>{" " + tr("is switched off. Its members, devices and history stay as they are.")}
          </>
        }
        confirmLabel={tr("Deactivate")}
        isLoading={deactivate.isPending}
        onConfirm={() => deactivating && deactivate.mutate(deactivating.id)}
      />
    </>
  );
};
