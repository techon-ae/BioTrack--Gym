import React, { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/context/AuthContext";
import { usePermissions } from "@/features/auth/hooks/usePermissions";
import { membershipsApi } from "@/features/memberships/services/memberships.service";
import { UserPlus } from "lucide-react";
import { ImportMembersButton } from "./ImportMembersButton";
import { AvatarChip, Button, DataTable, FileDown, toast, FilterBar, FilterSelect, RowMenu, SearchField, StatusBadge, type ColumnDef, type ServerPagination } from "@biometric/ui";
import { GENDER_LABEL, SUBSCRIPTION_STATUS_LABEL, toCents, type MemberRecord } from "@biometric/shared";
import type { BranchItem, DepartmentItem } from "../../organization/services/organization.service";
import { memberActions, type MemberActionHandlers } from "../lib/member-actions";
import { MEMBER_STATUS_LABEL, memberName, memberPhotoUrl } from "../lib/member-display";
import { MemberDetailPanel } from "./MemberDetailPanel";
import { MemberSideList } from "./MemberSideList";
import { tr } from "@/i18n";
import { errorMessage } from "@/lib/error-message";
import { membersApi } from "../services/members.service";
import { deviceControlApi } from "@/features/access-control/services/access-control.service";
import { ManualEntranceDialog } from "@/features/punches/components/ManualEntranceDialog";

interface MembersViewProps extends MemberActionHandlers {
  /** The current page of members (filtering and paging happen on the server). */
  members: MemberRecord[];
  isLoading?: boolean;
  pagination: ServerPagination;
  /** Today's shift of each person on this page (missing until it loads). */
  branchesList: BranchItem[];
  departmentsList: DepartmentItem[];
  branchFilter: string;
  onBranchFilterChange: (branchId: string) => void;
  deptFilter: string;
  onDeptFilterChange: (deptId: string) => void;
  statusFilter: string;
  onStatusFilterChange: (status: string) => void;
  searchText: string;
  onSearchTextChange: (text: string) => void;
  /** The "Search ID" box: part of the name or code, or the whole User ID. */
  idText?: string;
  onIdTextChange?: (text: string) => void;
  onResetFilters: () => void;
  /** Downloads the filtered list as an Excel file. */
  onExport?: () => void;
  /** The member shown beside the list (from the address); null shows the full table. */
  selectedId: string | null;
  /** Opens a member, or the table with null. */
  onSelect: (memberId: string | null) => void;
  /** Edit, transfer, terminate and reactivate need the members update right; without it there is no actions column. */
  canUpdate: boolean;
  canDelete?: boolean;
  /** Opens the register form (with the Excel import beside it); left out when the person may not register. */
  onRegister?: () => void;
}

export const MembersView: React.FC<MembersViewProps> = ({
  members,
  isLoading,
  pagination,
  branchesList,
  departmentsList,
  branchFilter,
  onBranchFilterChange,
  deptFilter,
  onDeptFilterChange,
  statusFilter,
  onStatusFilterChange,
  searchText,
  onSearchTextChange,
  idText = "",
  onIdTextChange,
  onResetFilters,
  onExport,
  onOpenEdit,
  onRequestDelete,
  onOpenTransfer,
  onOpenTerminate,
  onReactivate,
  canUpdate,
  canDelete = false,
  onRegister,
  selectedId,
  onSelect,
}) => {
  const close = useCallback(() => onSelect(null), [onSelect]);
  const open = useCallback((emp: MemberRecord) => onSelect(emp.id), [onSelect]);
  const { user } = useAuth();
  const perms = usePermissions(user, "members");
  const canSeeMemberships = perms.can("memberships", "read");
  const canEnter = perms.can("punches", "create");
  const canSyncDevices = perms.can("devices", "update");
  const [entranceFor, setEntranceFor] = useState<MemberRecord | null>(null);
  const syncDevices = useMutation({
    mutationFn: () => deviceControlApi.syncMembers(),
    onSuccess: (res) => toast.success(res.message),
    onError: (err) => toast.error(errorMessage(err, tr("Could not send the members to the devices."))),
  });
  const queryClient = useQueryClient();
  const whatsapp = useMutation({
    mutationFn: (v: { id: string; optIn: boolean }) => membersApi.setWhatsapp(v.id, v.optIn),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ["members"] });
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not change the WhatsApp setting."))),
  });
  const actions = useMemo<MemberActionHandlers>(
    () => ({
      onOpenEdit,
      onRequestDelete,
      onOpenTransfer,
      onOpenTerminate,
      onReactivate,
      onOpenDetails: open,
      onManualEntrance: canEnter ? setEntranceFor : undefined,
      onSyncDevices: canSyncDevices ? () => syncDevices.mutate() : undefined,
      onToggleWhatsapp: (emp, optIn) => whatsapp.mutate({ id: emp.id, optIn }),
    }),
    [onOpenEdit, onRequestDelete, onOpenTransfer, onOpenTerminate, onReactivate, open, canEnter, canSyncDevices, syncDevices, whatsapp]
  );

  const ids = members.map((m) => m.id);
  const summaries = useQuery({
    // Under the memberships key, so selling or paying refreshes it.
    queryKey: ["memberships", "member-summary", ids],
    queryFn: () => membershipsApi.memberSummary(ids),
    enabled: canSeeMemberships && ids.length > 0,
  });
  const byMember = useMemo(() => new Map((summaries.data ?? []).map((s) => [s.memberId, s])), [summaries.data]);

  const columns = useMemo<ColumnDef<MemberRecord>[]>(() => {
    const membershipColumns: ColumnDef<MemberRecord>[] = canSeeMemberships
      ? [
          {
            id: "membership",
            header: tr("Membership"),
            cell: ({ row }) => {
              const m = byMember.get(row.original.id);
              if (!m) return <span className="text-[13px] text-ink-3">{tr("None")}</span>;
              return (
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] text-ink">{m.planName}</span>
                    <StatusBadge status={m.status} label={tr(SUBSCRIPTION_STATUS_LABEL[m.status])} />
                  </div>
                  <span className={`block text-[11px] ${m.status === "EXPIRED" || (m.daysLeft !== null && m.daysLeft <= 7) ? "text-bad" : "text-ink-3"}`}>
                    {m.daysLeft === null
                      ? m.endDate
                      : m.daysLeft === 1
                        ? tr("last day")
                        : tr("{left} days left", { left: m.daysLeft })}
                  </span>
                </div>
              );
            },
          },
          {
            id: "balance",
            header: tr("Balance"),
            cell: ({ row }) => {
              const balance = byMember.get(row.original.id)?.balance ?? "0.00";
              return <span className={`text-[13px] ${toCents(balance) > 0 ? "font-semibold text-bad" : "text-ink-3"}`}>{balance}</span>;
            },
          },
        ]
      : [];
    const base: ColumnDef<MemberRecord>[] = [
      {
        accessorKey: "memberCode",
        header: tr("User ID"),
        cell: ({ row }) => (
          <div>
            <span className="font-mono text-[13px] font-semibold text-ink">{row.original.memberCode}</span>
          </div>
        ),
      },
      {
        accessorKey: "firstName",
        header: tr("Member"),
        cell: ({ row }) => {
          const emp = row.original;
          return (
            <div className="min-w-0">
              <AvatarChip name={memberName(emp)} src={memberPhotoUrl(emp)} />
              <span className="mt-0.5 block truncate ps-1 text-[11px] text-ink-3">{[emp.mobile || emp.phone, emp.email].filter(Boolean).join(" . ") || tr("No contact")}</span>
            </div>
          );
        },
      },
      {
        id: "contact",
        header: tr("Phone"),
        cell: ({ row }) => <span className="text-[13px] text-ink-2">{row.original.phone || row.original.mobile || ""}</span>,
      },
      {
        id: "email",
        header: tr("Email"),
        cell: ({ row }) => <span className="text-[13px] text-ink-2">{row.original.email || ""}</span>,
      },
      {
        accessorKey: "gender",
        header: tr("Gender"),
        cell: ({ row }) => <span className="text-[13px] text-ink-2">{row.original.gender ? tr(GENDER_LABEL[row.original.gender]) : ""}</span>,
      },
      {
        accessorKey: "departmentName",
        header: tr("Department"),
        cell: ({ row }) => (
          <div>
            <span className="text-[13px] text-ink">{row.original.departmentName || tr("Unassigned")}</span>
            <span className="block text-[11px] text-ink-3">{row.original.branchName || tr("No branch")}</span>
          </div>
        ),
      },
      {
        accessorKey: "designationName",
        header: tr("Designation"),
        cell: ({ row }) => <span className="text-[13px] text-ink-2">{row.original.designationName || tr("Not set")}</span>,
      },
      ...membershipColumns,
      {
        accessorKey: "joinDate",
        header: tr("Joined"),
        cell: ({ row }) => (
          <div className="text-[13px] text-ink-2">
            {row.original.joinDate || "N/A"}
            {row.original.endDate && <span className="block text-[11px] text-bad">{tr("Ended {endDate}", { endDate: row.original.endDate })}</span>}
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: tr("Status"),
        cell: ({ row }) => <StatusBadge status={row.original.status} label={tr(MEMBER_STATUS_LABEL[row.original.status])} />,
      },
    ];
    if (!canUpdate && !canDelete) return base;
    return [
      ...base,
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <RowMenu
              items={memberActions(row.original, actions, canUpdate, canDelete)}
              label={tr("Actions for {firstName}", { firstName: row.original.firstName })}
            />
          </div>
        ),
      },
    ];
  }, [canUpdate, canDelete, actions, canSeeMemberships, byMember]);

  const branchValue =
    branchesList.find((b) => b.name.toLowerCase() === branchFilter.toLowerCase())?.name ?? branchFilter;
  const filtered = branchFilter !== "ALL" || deptFilter !== "ALL" || statusFilter !== "ALL" || searchText || idText;

  const entrance = (
    <ManualEntranceDialog
      open={entranceFor !== null}
      onClose={() => setEntranceFor(null)}
      member={entranceFor ? { id: entranceFor.id, label: memberName(entranceFor) } : null}
    />
  );

  if (selectedId) {
    return (
      <div className="grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <MemberSideList
          members={members}
          isLoading={isLoading}
          selectedId={selectedId}
          onSelect={open}
          searchText={searchText}
          onSearchTextChange={onSearchTextChange}
          pagination={pagination}
        />
        <MemberDetailPanel
          memberId={selectedId}
          listed={members.find((e) => e.id === selectedId)}
          onClose={close}
          actions={actions}
          canUpdate={canUpdate}
          canDelete={canDelete}
        />
        {entrance}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {entrance}
      <FilterBar
        right={
          <>
            <span className="text-[13px] text-ink-2">
              <strong className="font-semibold text-ink">{pagination.total}</strong>{" " + tr("members")}
            </span>
            {filtered && (
              <Button variant="ghost" size="sm" onClick={onResetFilters}>
                {tr("Reset")}
              </Button>
            )}
            {onExport && (
              <Button variant="secondary" size="sm" className="gap-1.5" onClick={onExport}>
                <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                {tr("Excel")}
              </Button>
            )}
            {onIdTextChange && <SearchField value={idText} onValueChange={onIdTextChange} placeholder={tr("Search ID")} className="[&>input]:w-32" />}
            <SearchField value={searchText} onValueChange={onSearchTextChange} placeholder={tr("Search code, name, ID...")} />
            {onRegister && (
              <>
                <ImportMembersButton />
                <Button variant="primary" className="gap-1.5" onClick={onRegister}>
                  <UserPlus className="w-3.5 h-3.5" />
                  {tr("Register member")}
                </Button>
              </>
            )}
          </>
        }
      >
        <FilterSelect label={tr("Branch")} value={branchValue} onChange={(e) => onBranchFilterChange(e.target.value)}>
          <option value="ALL">{tr("All branches")}</option>
          {branchesList.map((b) => (
            <option key={b.id} value={b.name}>
              {b.name}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label={tr("Department")} value={deptFilter} onChange={(e) => onDeptFilterChange(e.target.value)}>
          <option value="ALL">{tr("All departments")}</option>
          {departmentsList
            .filter((d) => branchFilter === "ALL" || d.branchId === branchFilter || d.branchName.toLowerCase() === branchFilter.toLowerCase())
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} {branchFilter === "ALL" ? `(${d.branchName})` : ""}
              </option>
            ))}
        </FilterSelect>
        <FilterSelect label={tr("Status")} value={statusFilter} onChange={(e) => onStatusFilterChange(e.target.value)}>
          <option value="ALL">{tr("All statuses")}</option>
          <option value="ACTIVE">{tr("Active")}</option>
          <option value="INACTIVE">{tr("Inactive")}</option>
          <option value="TERMINATED">{tr("Ended")}</option>
        </FilterSelect>
      </FilterBar>

      <DataTable
        columns={columns}
        data={members}
        isLoading={isLoading}
        serverPagination={pagination}
        onRowClick={open}
        emptyMessage={tr("No members found matching filter criteria.")}
      />
    </div>
  );
};
