import React, { useMemo } from "react";
import { FolderKanban, UserCheck, Trash2, Edit3, Users, Plus, CheckCircle2 } from "lucide-react";
import { DataTable, type ColumnDef, Badge, Button, Card } from "@biometric/ui";
import type { EmployeeGroupRecord } from "@biometric/shared";

interface EmployeeGroupsViewProps {
  groups: EmployeeGroupRecord[];
  onOpenCreateGroup: () => void;
  onEditGroup: (grp: EmployeeGroupRecord) => void;
  onDeleteGroup: (id: string, name: string) => void;
}

export const EmployeeGroupsView: React.FC<EmployeeGroupsViewProps> = ({
  groups,
  onOpenCreateGroup,
  onEditGroup,
  onDeleteGroup,
}) => {
  const groupColumns = useMemo<ColumnDef<EmployeeGroupRecord>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Group Name & Purpose",
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
              <FolderKanban className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold text-slate-900 text-sm block">{row.original.name}</span>
              <span className="text-xs text-slate-500 line-clamp-1">
                {row.original.description || "No description provided."}
              </span>
            </div>
          </div>
        ),
      },
      {
        accessorKey: "memberCount",
        header: "Enrolled Size",
        cell: ({ row }) => {
          const count = row.original.memberCount || row.original.members?.length || 0;
          return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
              <Users className="w-3.5 h-3.5" />
              {count} Staff Members
            </span>
          );
        },
      },
      {
        id: "membersList",
        header: "Assigned Members",
        cell: ({ row }) => {
          const members = row.original.members || [];
          if (members.length === 0) {
            return <span className="text-xs text-slate-400 italic">No members assigned</span>;
          }
          return (
            <div className="flex flex-wrap gap-1 max-w-sm">
              {members.slice(0, 3).map((m, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 text-[11px] bg-slate-50 border border-slate-200 px-2 py-0.5 rounded text-slate-700 font-medium"
                >
                  <UserCheck className="w-3 h-3 text-blue-500" />
                  {m.firstName} ({m.employeeCode})
                </span>
              ))}
              {members.length > 3 && (
                <span className="text-[10px] bg-blue-50 text-blue-600 font-bold px-1.5 py-0.5 rounded">
                  +{members.length - 3} more
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: "status",
        header: "Roster Status",
        cell: () => (
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded font-medium">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            Active Roster
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const grp = row.original;
          return (
            <div className="flex items-center gap-2">
              <button
                onClick={() => onEditGroup(grp)}
                title="Edit Group Roster"
                className="p-1.5 bg-white hover:bg-blue-50 text-blue-600 rounded-md border border-blue-200 transition-colors shadow-2xs"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onDeleteGroup(grp.id, grp.name)}
                title="Remove Group"
                className="p-1.5 bg-white hover:bg-rose-50 text-rose-600 rounded-md border border-rose-200 transition-colors shadow-2xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        },
      },
    ],
    [onEditGroup, onDeleteGroup]
  );

  return (
    <div className="space-y-6">
      {/* Top Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Total Rosters</span>
            <span className="text-2xl font-bold text-slate-900 block mt-0.5">{groups.length}</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <FolderKanban className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Policy Roster Scope</span>
            <span className="text-2xl font-bold text-indigo-600 block mt-0.5">Cross-Dept</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Quick Action</span>
            <span className="text-xs text-slate-500 block mt-1">Free lists for schedules</span>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={onOpenCreateGroup}
            className="text-xs shadow-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Group
          </Button>
        </Card>
      </div>

      {/* TanStack DataTable */}
      <DataTable
        columns={groupColumns}
        data={groups}
        pageSize={10}
        emptyMessage="No employee groups registered."
      />
    </div>
  );
};
