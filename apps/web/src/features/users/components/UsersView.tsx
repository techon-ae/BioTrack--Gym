import React, { useMemo, useState } from "react";
import { Shield, ShieldOff, KeyRound, UserCheck, UserX, Clock, Mail } from "lucide-react";
import { DataTable, FilterBar, FilterSelect, SearchField, type ColumnDef, StatusBadge, formatInstantDateTime, RowMenu, type RowMenuItem } from "@biometric/ui";
import { ACCESS_SCOPE_LABEL, Role, describeAccess } from "@biometric/shared";
import type { UserAccountItem } from "../services/users.service";
import { useCustomRoleMutations, useCustomRoles } from "../hooks/useCustomRoles";
import { ChangeRoleDialog } from "./ChangeRoleDialog";
import { ResetPasswordDialog } from "./ResetPasswordDialog";
import { DisableTwoStepDialog } from "./DisableTwoStepDialog";
import { ChangeEmailDialog } from "./ChangeEmailDialog";
import { accountName } from "../lib/account-name";
import { ROLE_META } from "./role-permissions/role-meta";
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
  const [emailing, setEmailing] = useState<UserAccountItem | null>(null);
  const [unlocking, setUnlocking] = useState<UserAccountItem | null>(null);
  const { user: me } = useAuth();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const userColumns = useMemo<ColumnDef<UserAccountItem>[]>(
    () => (
      [
      {
        id: "account",
        header: "Account",
        accessorFn: (u) => accountName(u),
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-primary">
              <Mail className="h-4 w-4" />
            </div>
            <div>
              <span className="block text-sm font-semibold text-ink">{accountName(row.original)}</span>
              {!row.original.email && <span className="text-[11px] text-amber-700">No email: signs in with this username</span>}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "role",
        header: "Role & Permission Level",
        cell: ({ row }) => (
          <span className="text-xs font-medium text-ink">
            {row.original.customRoleName ?? ROLE_META.find((r) => r.id === row.original.role)?.label ?? row.original.role}
          </span>
        ),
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
          // Your own password is changed on your profile page, which asks for the current one.
          const items: RowMenuItem[] = [
            ...(canChangeRole ? [{ label: "Change role", icon: Shield, onSelect: () => setChanging(u) }] : []),
            ...(canUpdate && (u.id !== me?.id || canChangeRole) ? [{ label: "Change email", icon: Mail, onSelect: () => setEmailing(u) }] : []),
            ...(canUpdate && u.id !== me?.id ? [{ label: "Reset password", icon: KeyRound, onSelect: () => setResetting(u) }] : []),
            ...(canUpdate && u.id !== me?.id && u.twoStepEnabled
              ? [{ label: "Turn off two-step sign-in", icon: ShieldOff, onSelect: () => setUnlocking(u) }]
              : []),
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
              <RowMenu label={`Actions for ${accountName(u)}`} items={items} />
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

  return (
    <div className="space-y-6">
      <FilterBar right={<SearchField value={search} onValueChange={setSearch} placeholder="Search email or name..." />}>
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
      <DisableTwoStepDialog user={unlocking} onClose={() => setUnlocking(null)} />
      <ChangeEmailDialog user={emailing} onClose={() => setEmailing(null)} />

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

