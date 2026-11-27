import React, { useMemo, useState } from "react";
import {
  Shield,
  Key,
  KeyRound,
  Users2,
  Building,
  UserCheck,
  UserX,
  Clock,
  ShieldCheck,
  Mail,
  User,
} from "lucide-react";
import { DataTable, FilterBar, FilterSelect, SearchField, type ColumnDef, StatCard, StatusBadge, formatInstantDateTime, RowMenu, type RowMenuItem } from "@biometric/ui";
import { ACCESS_SCOPE_LABEL, Role, describeAccess } from "@biometric/shared";
import type { UserAccountItem } from "../services/users.service";
import { useCustomRoleMutations, useCustomRoles } from "../hooks/useCustomRoles";
import { ChangeRoleDialog } from "./ChangeRoleDialog";
import { ResetPasswordDialog } from "./ResetPasswordDialog";
import { useAuth } from "../../auth/hooks/useAuth";

interface UsersViewProps {
  users: UserAccountItem[];
  onToggleStatus: (userId: string, currentStatus: boolean) => void;
  /** Company Admin: may give accounts another role (built-in or custom). */
  canChangeRole?: boolean;
  /** Suspending or activating a login needs the users update right. */
  canUpdate: boolean;
}

export const UsersView: React.FC<UsersViewProps> = ({
  users,
  onToggleStatus,
  canChangeRole = false,
  canUpdate,
}) => {
  const customRoles = useCustomRoles();
  const { changeUserRole } = useCustomRoleMutations();
  const [changing, setChanging] = useState<UserAccountItem | null>(null);
  const [resetting, setResetting] = useState<UserAccountItem | null>(null);
  const { user: me } = useAuth();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const userColumns = useMemo<ColumnDef<UserAccountItem>[]>(
    () => (
      [
      {
        accessorKey: "username",
        header: "Portal Username",
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-primary">
              <Key className="w-4 h-4" />
            </div>
            <div>
              <span className="block text-sm font-semibold text-ink">
                {row.original.username}
              </span>
              <span className="text-[11px] text-ink-3">ID {row.original.id.slice(0, 8)}</span>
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
            return (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200/80 px-2 py-0.5 rounded">
                <Shield className="w-3 h-3 text-indigo-600" />
                {row.original.customRoleName}
              </span>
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
        id: "access",
        header: "Sees (data access)",
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div className="max-w-56">
              <span className="text-[11px] font-medium text-slate-500">
                {ACCESS_SCOPE_LABEL[u.access.kind].label}
              </span>
              <span className="block text-xs font-medium text-slate-800">{describeAccess(u.access)}</span>
              {u.employeeName && (
                <span className="block text-[11px] text-slate-500">
                  Linked: {u.employeeName} ({u.employeeCode})
                </span>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "isActive",
        header: "Account Status",
        cell: ({ row }) => <StatusBadge status={row.original.isActive ? "ACTIVE" : "SUSPENDED"} />,
      },
      {
        accessorKey: "lastLoginAt",
        header: "Last Sign-In",
        cell: ({ row }) =>
          row.original.lastLoginAt ? (
            <div className="flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-ink-2">
              <Clock className="h-3 w-3 text-ink-3" />
              <span>{formatInstantDateTime(row.original.lastLoginAt)}</span>
            </div>
          ) : (
            <span className="text-xs text-ink-3">Never signed in</span>
          ),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => {
          const u = row.original;
          // Your own password is changed from your menu, which asks for the current one.
          const items: RowMenuItem[] = [
            ...(canChangeRole ? [{ label: "Change role", icon: Shield, onSelect: () => setChanging(u) }] : []),
            ...(canUpdate && u.id !== me?.id ? [{ label: "Reset password", icon: KeyRound, onSelect: () => setResetting(u) }] : []),
            ...(canUpdate
              ? [
                  u.isActive
                    ? { label: "Suspend login", icon: UserX, tone: "danger" as const, separated: true, onSelect: () => onToggleStatus(u.id, u.isActive) }
                    : { label: "Activate login", icon: UserCheck, separated: true, onSelect: () => onToggleStatus(u.id, u.isActive) },
                ]
              : []),
          ];
          return (
            <div className="flex justify-end">
              <RowMenu label={`Actions for ${u.username}`} items={items} />
            </div>
          );
        },
      },
      ] as ColumnDef<UserAccountItem>[]
    ).filter((col) => canUpdate || canChangeRole || col.id !== "actions"),
    [onToggleStatus, canChangeRole, canUpdate, me?.id]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter(
      (u) =>
        (roleFilter === "ALL" || u.role === roleFilter) &&
        (statusFilter === "ALL" || (statusFilter === "ACTIVE") === u.isActive) &&
        (!q || [u.username, u.email ?? "", u.employeeName ?? "", u.employeeCode ?? "", u.customRoleName ?? ""].some((v) => v.toLowerCase().includes(q)))
    );
  }, [users, search, roleFilter, statusFilter]);

  const activeCount = users.filter((u) => u.isActive).length;
  const adminCount = users.filter(
    (u) => u.role === Role.COMPANY_ADMIN || u.role === Role.BRANCH_ADMIN
  ).length;

  return (
    <div className="space-y-6">
      {/* Top Summary Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Accounts" value={users.length} hint="People who can sign in" icon={Users2} />
        <StatCard
          label="Active logins"
          value={activeCount}
          hint={users.length - activeCount > 0 ? `${users.length - activeCount} switched off` : "Everyone is active"}
          icon={UserCheck}
        />
        <StatCard label="Administrators" value={adminCount} hint="Company and branch admins" icon={ShieldCheck} />
      </div>

      {/* Main Table */}
      <FilterBar right={<SearchField value={search} onValueChange={setSearch} placeholder="Search username, email, name..." />}>
        <FilterSelect label="Role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="ALL">All roles</option>
          {Object.values(Role).map((r) => (
            <option key={r} value={r}>
              {r.replace(/_/g, " ")}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
        </FilterSelect>
      </FilterBar>
      <DataTable
        columns={userColumns}
        data={visible}
        noun="accounts"
        emptyMessage={users.length ? "No accounts match the filters." : "No portal user accounts found."}
      />

      <ResetPasswordDialog user={resetting} onClose={() => setResetting(null)} />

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

