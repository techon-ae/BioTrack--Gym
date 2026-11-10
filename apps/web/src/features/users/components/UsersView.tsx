import React, { useMemo, useState } from "react";
import {
  Shield,
  Key,
  Users2,
  Building,
  UserCheck,
  UserX,
  Clock,
  ShieldCheck,
  Mail,
  User,
} from "lucide-react";
import { DataTable, type ColumnDef, Badge, Button, Card } from "@biometric/ui";
import { ROLE_REACH, Role, type CustomRoleBase } from "@biometric/shared";
import type { UserAccountItem } from "../services/users.service";
import { useCustomRoleMutations, useCustomRoles } from "../hooks/useCustomRoles";
import { ChangeRoleDialog } from "./ChangeRoleDialog";

interface UsersViewProps {
  users: UserAccountItem[];
  onToggleStatus: (userId: string, currentStatus: boolean) => void;
  /** Company Admin: may give accounts another role (built-in or custom). */
  canChangeRole?: boolean;
}

export const UsersView: React.FC<UsersViewProps> = ({
  users,
  onToggleStatus,
  canChangeRole = false,
}) => {
  const customRoles = useCustomRoles();
  const { changeUserRole } = useCustomRoleMutations();
  const [changing, setChanging] = useState<UserAccountItem | null>(null);

  const userColumns = useMemo<ColumnDef<UserAccountItem>[]>(
    () => [
      {
        accessorKey: "username",
        header: "Portal Username",
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <Key className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold text-slate-900 text-sm font-mono block">
                {row.original.username}
              </span>
              <span className="text-[11px] text-slate-400 font-mono">ID: {row.original.id.slice(0, 8)}...</span>
            </div>
          </div>
        ),
      },
      {
        accessorKey: "email",
        header: "Work Email",
        cell: ({ row }) =>
          row.original.email ? (
            <div className="flex items-center gap-1.5 text-xs text-slate-700">
              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{row.original.email}</span>
            </div>
          ) : (
            <span className="text-xs text-slate-400 italic">No email registered</span>
          ),
      },
      {
        accessorKey: "role",
        header: "Role & Permission Level",
        cell: ({ row }) => {
          const role = row.original.role;
          if (row.original.customRoleName) {
            const reach = role !== Role.COMPANY_ADMIN ? ROLE_REACH[role as CustomRoleBase]?.label : null;
            return (
              <div>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200/80 px-2 py-0.5 rounded">
                  <Shield className="w-3 h-3 text-indigo-600" />
                  {row.original.customRoleName}
                </span>
                {reach && <span className="mt-0.5 block text-[11px] text-slate-500">Sees: {reach.toLowerCase()}</span>}
              </div>
            );
          }
          switch (role) {
            case Role.COMPANY_ADMIN:
              return (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-700 bg-purple-50 border border-purple-200/80 px-2 py-0.5 rounded">
                  <ShieldCheck className="w-3 h-3 text-purple-600" />
                  COMPANY ADMIN (MASTER)
                </span>
              );
            case Role.HR_ADMIN:
              return (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200/80 px-2 py-0.5 rounded">
                  <Users2 className="w-3 h-3 text-blue-600" />
                  HR ADMIN
                </span>
              );
            case Role.BRANCH_ADMIN:
              return (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded">
                  <Building className="w-3 h-3 text-emerald-600" />
                  BRANCH ADMIN
                </span>
              );
            case Role.MANAGER:
              return (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded">
                  <Shield className="w-3 h-3 text-amber-600" />
                  DEPARTMENT MANAGER
                </span>
              );
            case Role.EMPLOYEE:
            default:
              return (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                  <User className="w-3 h-3 text-slate-500" />
                  EMPLOYEE PORTAL
                </span>
              );
          }
        },
      },
      {
        id: "assignmentScope",
        header: "Operational Scope / Link",
        cell: ({ row }) => {
          const u = row.original;
          if (u.role === Role.BRANCH_ADMIN) {
            return (
              <span className="inline-flex items-center gap-1 text-xs text-blue-800 font-semibold bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded">
                <Building className="w-3 h-3 text-blue-600" />
                {u.branchName || "Branch Bound"}
              </span>
            );
          }
          if (u.role === Role.EMPLOYEE && u.employeeName) {
            return (
              <div>
                <span className="text-xs font-semibold text-slate-900 block">
                  {u.employeeName}
                </span>
                <span className="text-[11px] text-slate-500 font-mono">
                  {u.employeeCode}
                </span>
              </div>
            );
          }
          if (u.role === Role.COMPANY_ADMIN) {
            return (
              <span className="text-xs text-slate-500 italic">
                All Global Branches (Master)
              </span>
            );
          }
          return <span className="text-xs text-slate-400 italic">Company-Wide</span>;
        },
      },
      {
        accessorKey: "isActive",
        header: "Account Status",
        cell: ({ row }) =>
          row.original.isActive ? (
            <Badge variant="success">ACTIVE</Badge>
          ) : (
            <Badge variant="danger">SUSPENDED</Badge>
          ),
      },
      {
        accessorKey: "lastLoginAt",
        header: "Last Sign-In",
        cell: ({ row }) =>
          row.original.lastLoginAt ? (
            <div className="flex items-center gap-1 text-xs text-slate-600 font-medium">
              <Clock className="w-3 h-3 text-slate-400" />
              <span>{new Date(row.original.lastLoginAt).toLocaleDateString()}</span>
            </div>
          ) : (
            <span className="text-xs text-slate-400 italic">Never logged in</span>
          ),
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div className="flex items-center gap-2">
              <button
                onClick={() => onToggleStatus(u.id, u.isActive)}
                title={u.isActive ? "Suspend User Login" : "Activate User Login"}
                className={`p-1.5 rounded-md border transition-colors shadow-2xs cursor-pointer ${
                  u.isActive
                    ? "bg-white hover:bg-rose-50 text-rose-600 border-rose-200"
                    : "bg-white hover:bg-emerald-50 text-emerald-600 border-emerald-200"
                }`}
              >
                {u.isActive ? (
                  <UserX className="w-3.5 h-3.5" />
                ) : (
                  <UserCheck className="w-3.5 h-3.5" />
                )}
              </button>
              {canChangeRole && (
                <Button size="sm" variant="outline" className="whitespace-nowrap text-xs" onClick={() => setChanging(u)}>
                  Change role
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [onToggleStatus, canChangeRole]
  );

  const activeCount = users.filter((u) => u.isActive).length;
  const adminCount = users.filter(
    (u) => u.role === Role.COMPANY_ADMIN || u.role === Role.BRANCH_ADMIN
  ).length;

  return (
    <div className="space-y-6">
      {/* Top Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Total Portal Accounts</span>
            <span className="text-2xl font-bold text-slate-900 block mt-0.5">{users.length} Users</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <Users2 className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Active Logins</span>
            <span className="text-2xl font-bold text-emerald-600 block mt-0.5">{activeCount} Enabled</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <UserCheck className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Administrators</span>
            <span className="text-2xl font-bold text-purple-600 block mt-0.5">{adminCount} Admins</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </Card>
      </div>

      {/* Main Table */}
      <DataTable
        columns={userColumns}
        data={users}
        emptyMessage="No portal user accounts found."
      />

      <ChangeRoleDialog
        user={changing}
        customRoles={customRoles.data ?? []}
        isSaving={changeUserRole.isPending}
        onClose={() => setChanging(null)}
        onSubmit={(data) =>
          changing && changeUserRole.mutate({ userId: changing.id, data }, { onSuccess: () => setChanging(null) })
        }
      />
    </div>
  );
};

