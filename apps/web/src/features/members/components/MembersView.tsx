import React, { useCallback, useMemo } from "react";
import { AvatarChip, Button, DataTable, FilterBar, FilterSelect, RowMenu, SearchField, StatusBadge, type ColumnDef, type ServerPagination } from "@biometric/ui";
import type { MemberRecord } from "@biometric/shared";
import type { BranchItem, DepartmentItem } from "../../organization/services/organization.service";
import { memberActions, type MemberActionHandlers } from "../lib/member-actions";
import { MEMBER_STATUS_LABEL, memberName, memberPhotoUrl } from "../lib/member-display";
import { MemberDetailPanel } from "./MemberDetailPanel";
import { MemberSideList } from "./MemberSideList";
import { tr } from "@/i18n";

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
  onResetFilters: () => void;
  /** The member shown beside the list (from the address); null shows the full table. */
  selectedId: string | null;
  /** Opens a member, or the table with null. */
  onSelect: (memberId: string | null) => void;
  /** Edit, transfer, terminate and reactivate need the members update right; without it there is no actions column. */
  canUpdate: boolean;
  canDelete?: boolean;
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
  onResetFilters,
  onOpenEdit,
  onRequestDelete,
  onOpenTransfer,
  onOpenTerminate,
  onReactivate,
  canUpdate,
  canDelete = false,
  selectedId,
  onSelect,
}) => {
  const close = useCallback(() => onSelect(null), [onSelect]);
  const open = useCallback((emp: MemberRecord) => onSelect(emp.id), [onSelect]);
  const actions = useMemo<MemberActionHandlers>(
    () => ({ onOpenEdit, onRequestDelete, onOpenTransfer, onOpenTerminate, onReactivate }),
    [onOpenEdit, onRequestDelete, onOpenTransfer, onOpenTerminate, onReactivate]
  );

  const columns = useMemo<ColumnDef<MemberRecord>[]>(() => {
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
              <span className="mt-0.5 block truncate ps-1 text-[11px] text-ink-3">{emp.email || emp.mobile || emp.phone || tr("No contact")}</span>
            </div>
          );
        },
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
  }, [canUpdate, canDelete, actions]);

  const branchValue =
    branchesList.find((b) => b.name.toLowerCase() === branchFilter.toLowerCase())?.name ?? branchFilter;
  const filtered = branchFilter !== "ALL" || deptFilter !== "ALL" || statusFilter !== "ALL" || searchText;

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
      </div>
    );
  }

  return (
    <div className="space-y-5">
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
            <SearchField value={searchText} onValueChange={onSearchTextChange} placeholder={tr("Search code, name, ID...")} />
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
