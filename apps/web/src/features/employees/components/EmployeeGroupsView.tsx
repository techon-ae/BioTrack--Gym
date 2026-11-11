import React, { useMemo } from "react";
import { FolderKanban, Trash2, Edit3, Users, UserX } from "lucide-react";
import { DataTable, type ColumnDef, StatCard } from "@biometric/ui";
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
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <FolderKanban className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 text-sm block">{row.original.name}</span>
                  {row.original.description && (
                    <span className="text-xs text-slate-500 line-clamp-1">{row.original.description}</span>
                  )}
                </div>
              </div>
            ),
          },
          {
            accessorKey: "memberCount",
            header: "Members",
            cell: ({ row }) => {
              const count = memberCountOf(row.original);
              return (
                <span className="inline-flex items-center gap-1.5 text-sm text-slate-700 tabular-nums">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  {plural(count, "person", "people")}
                </span>
              );
            },
          },
          {
            id: "membersList",
            header: "Who is in it",
            cell: ({ row }) => {
              const members = row.original.members || [];
              if (members.length === 0) {
                return <span className="text-xs text-slate-400">Nobody yet</span>;
              }
              return (
                <div className="flex flex-wrap gap-1 max-w-sm">
                  {members.slice(0, 3).map((m) => (
                    <span
                      key={m.employeeCode}
                      className="inline-flex items-center text-[11px] bg-slate-50 border border-slate-200 px-2 py-0.5 rounded text-slate-700 font-medium"
                    >
                      {m.firstName} <span className="ml-1 text-slate-400">{m.employeeCode}</span>
                    </span>
                  ))}
                  {members.length > 3 && (
                    <span className="text-[11px] bg-blue-50 text-blue-700 font-semibold px-1.5 py-0.5 rounded">
                      +{members.length - 3} more
                    </span>
                  )}
                </div>
              );
            },
          },
          {
            id: "actions",
            header: "Actions",
            cell: ({ row }) => {
              const grp = row.original;
              return (
                <div className="flex items-center gap-2">
                  {canUpdate && (
                    <button
                      type="button"
                      onClick={() => onEditGroup(grp)}
                      title="Edit group"
                      aria-label={`Edit ${grp.name}`}
                      className="p-1.5 bg-white hover:bg-blue-50 text-blue-600 rounded-md border border-blue-200 transition-colors shadow-2xs"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => onDeleteGroup(grp.id, grp.name)}
                      title="Delete group"
                      aria-label={`Delete ${grp.name}`}
                      className="p-1.5 bg-white hover:bg-rose-50 text-rose-600 rounded-md border border-rose-200 transition-colors shadow-2xs"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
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
        emptyMessage="No groups yet. Add one to give a shift or rule to many people at once."
      />
    </div>
  );
};
