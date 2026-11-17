import React, { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MapPin, Pencil, PowerOff } from "lucide-react";
import { Avatar, ConfirmDialog, DataTable, FormDialog, FormField, Input, RowMenu, toast, type ColumnDef, type RowMenuItem } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { organizationApi, type BranchItem } from "../services/organization.service";
import { organizationKeys } from "../hooks/useOrganization";
import { BranchAreaDialog } from "./BranchAreaDialog";

interface BranchesViewProps {
  branches: BranchItem[];
  /** Can change branches: set the punching area (web clock-in) and deactivate. */
  canEdit?: boolean;
}

/** The company's locations: time zone, headcount and where people may clock in from the app. */
export const BranchesView: React.FC<BranchesViewProps> = ({ branches, canEdit = false }) => {
  const queryClient = useQueryClient();
  const [editingArea, setEditingArea] = useState<BranchItem | null>(null);
  const [deactivating, setDeactivating] = useState<BranchItem | null>(null);
  const [editing, setEditing] = useState<BranchItem | null>(null);
  const [name, setName] = useState("");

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
        id: "area",
        header: "Punching area (app)",
        enableSorting: false,
        cell: ({ row }) => {
          const b = row.original;
          const set = b.latitude != null && b.longitude != null;
          return (
            <span className={`inline-flex items-center gap-1.5 ${set ? "text-ink-2" : "text-ink-3"}`}>
              <MapPin className={`h-3.5 w-3.5 ${set ? "text-emerald-600" : "text-slate-300"}`} aria-hidden="true" />
              {set ? `${b.geofenceRadiusM ?? 200} m circle` : "Not set"}
            </span>
          );
        },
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
    if (canEdit) {
      base.push({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        cell: ({ row }) => {
          const b = row.original;
          const set = b.latitude != null && b.longitude != null;
          const items: RowMenuItem[] = [
            {
              label: "Edit",
              icon: Pencil,
              onSelect: () => {
                setEditing(b);
                setName(b.name);
              },
            },
            { label: set ? "Edit punching area" : "Set punching area", icon: MapPin, onSelect: () => setEditingArea(b) },
          ];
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
  }, [canEdit]);

  return (
    <>
      <DataTable columns={columns} data={branches} pageSize={10} noun="branches" emptyMessage="No branches yet. Add one to get started." />
      <BranchAreaDialog branch={editingArea} onClose={() => setEditingArea(null)} />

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
