import React, { useMemo } from "react";
import { FolderKanban, Trash2, Pencil, Users, UserX } from "lucide-react";
import { Avatar, DataTable, RowMenu, type ColumnDef, type RowMenuItem, StatCard } from "@biometric/ui";
import type { EmployeeGroupRecord } from "@biometric/shared";

interface EmployeeGroupsViewProps {
  groups: EmployeeGroupRecord[];
  onEditGroup: (grp: EmployeeGroupRecord) => void;
  onDeleteGroup: (id: string, name: string) => void;
  canUpdate: boolean;
  canDelete: boolean;
}

const memberCountOf = (g: EmployeeGroupRecord) => g.memberCount || g.members?.length || 0;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const EmployeeGroupsView: React.FC<EmployeeGroupsViewProps> = ({
  groups,
  onEditGroup,
  onDeleteGroup,
  canUpdate,
  canDelete,
}) => {
  const groupColumns = useMemo<ColumnDef<EmployeeGroupRecord>[]>(
    () =>
      (
        [
          {
            accessorKey: "name",
            header: "Group",
            cell: ({ row }) => (
              <div className="flex items-center gap-3">
                <Avatar name={row.original.name} size="sm" />
                <div className="min-w-0">
                  <span className="block font-medium text-ink">{row.original.name}</span>
                  {row.original.description && <span className="line-clamp-1 text-xs text-ink-2">{row.original.description}</span>}
                </div>
              </div>
            ),
          },
          {
            accessorKey: "memberCount",
            header: "Members",
            cell: ({ row }) => {
              const count = memberCountOf(row.original);
              return <span className="tabular-nums text-ink-2">{plural(count, "person", "people")}</span>;
            },
          },
          {
            id: "membersList",
            header: "Who is in it",
            enableSorting: false,
            cell: ({ row }) => {
              const members = row.original.members || [];
              if (members.length === 0) return <span className="text-ink-3">Nobody yet</span>;
              const shown = members.slice(0, 5);
              return (
                <div className="flex items-center">
                  <div className="flex -space-x-2">
                    {shown.map((m) => (
                      <Avatar key={m.employeeCode} name={`${m.firstName} ${m.lastName ?? ""}`.trim()} size="sm" className="ring-2 ring-white" title={`${m.firstName} ${m.lastName ?? ""} (${m.employeeCode})`.trim()} />
                    ))}
                  </div>
                  {members.length > shown.length && (
                    <span className="ml-2 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary">+{members.length - shown.length}</span>
                  )}
                </div>
              );
            },
          },
          {
            id: "actions",
            header: () => <span className="sr-only">Actions</span>,
            enableSorting: false,
            cell: ({ row }) => {
              const grp = row.original;
              const items: RowMenuItem[] = [];
              if (canUpdate) items.push({ label: "Edit", icon: Pencil, onSelect: () => onEditGroup(grp) });
              if (canDelete) items.push({ label: "Delete", icon: Trash2, tone: "danger", separated: canUpdate, onSelect: () => onDeleteGroup(grp.id, grp.name) });
              return (
                <div className="flex justify-end">
                  <RowMenu items={items} label={`Actions for ${grp.name}`} />
                </div>
              );
            },
          },
        ] as ColumnDef<EmployeeGroupRecord>[]
      ).filter((col) => canUpdate || canDelete || col.id !== "actions"),
    [onEditGroup, onDeleteGroup, canUpdate, canDelete]
  );

  const counts = groups.map(memberCountOf);
  const largest = counts.length > 0 ? Math.max(...counts) : 0;
  const emptyGroups = counts.filter((n) => n === 0).length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Groups" value={groups.length} hint="Used for shifts and rules" icon={FolderKanban} />
        <StatCard
          label="Largest group"
          value={largest}
          hint={largest === 1 ? "person" : "people"}
          icon={Users}
          tone="bg-indigo-50 text-indigo-600"
        />
        <StatCard
          label="Empty groups"
          value={emptyGroups}
          hint={emptyGroups > 0 ? "Add people or delete them" : "Every group has people"}
          icon={UserX}
          tone="bg-amber-50 text-amber-600"
        />
      </div>

      <DataTable
        columns={groupColumns}
        data={groups}
        pageSize={10}
        noun="groups"
        emptyMessage="No groups yet. Add one to give a shift or rule to many people at once."
      />
    </div>
  );
};
