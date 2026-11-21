import React, { useMemo } from "react";
import { Badge, Button, DataTable, type ColumnDef } from "@biometric/ui";
import { canDecide, canRevoke, type RequestItem, type RequestStatus } from "@biometric/shared";
import { describeWhen, formatStamp } from "../lib/format";

export type RowAction = "approve" | "reject" | "revoke";

export const STATUS_BADGE: Record<RequestStatus, { label: string; variant: "warning" | "success" | "danger" | "neutral" }> = {
  PENDING: { label: "Pending", variant: "warning" },
  APPROVED: { label: "Approved", variant: "success" },
  REJECTED: { label: "Rejected", variant: "danger" },
  REVOKED: { label: "Revoked", variant: "neutral" },
};

interface RequestTableProps {
  items: RequestItem[];
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  /** Own requests: no employee column and no decision buttons. */
  mine: boolean;
  canDecideType: boolean;
  canRevokeType: boolean;
  onAction: (row: RequestItem, action: RowAction) => void;
  onOpen: (row: RequestItem) => void;
  /** Employee Leave: no status, no approve/reject, no history; the only action is "Remove". */
  recordOnly?: boolean;
}

export const RequestTable: React.FC<RequestTableProps> = ({
  recordOnly = false,
  items,
  total,
  page,
  pageSize,
  onPageChange,
  mine,
  canDecideType,
  canRevokeType,
  onAction,
  onOpen,
}) => {
  const columns = useMemo<ColumnDef<RequestItem>[]>(() => {
    const cols: ColumnDef<RequestItem>[] = [
      {
        id: "when",
        header: "When",
        cell: ({ row }) => {
          const w = describeWhen(row.original);
          return (
            <button type="button" onClick={() => onOpen(row.original)} className="text-left">
              <span className="block text-sm font-medium text-slate-900 hover:underline">{w.main}</span>
              <span className="block text-xs text-slate-500">{w.sub}</span>
            </button>
          );
        },
      },
      {
        id: "reason",
        header: "Reason",
        cell: ({ row }) => (
          <span className="line-clamp-2 max-w-64 text-sm text-slate-600">{row.original.reason || "-"}</span>
        ),
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => {
          const s = STATUS_BADGE[row.original.status];
          return (
            <div>
              <Badge variant={s.variant}>{s.label}</Badge>
              {row.original.autoApproved && <span className="mt-1 block text-[11px] text-slate-500">Auto approved</span>}
            </div>
          );
        },
      },
      {
        id: "decided",
        header: "Added / decided",
        cell: ({ row }) => (
          <div className="text-xs text-slate-500">
            <div>
              Added by {row.original.createdByName ?? "-"}, {formatStamp(row.original.createdAt)}
            </div>
            {row.original.decidedAt && (
              <div>
                {STATUS_BADGE[row.original.status].label} by {row.original.decidedByName ?? "-"},{" "}
                {formatStamp(row.original.decidedAt)}
              </div>
            )}
          </div>
        ),
      },
    ];

    if (recordOnly) {
      const keep = cols.filter((c) => c.id === "when" || c.id === "reason");
      keep.unshift({
        id: "employee",
        header: "Employee",
        cell: ({ row }) => (
          <div>
            <div className="text-sm font-semibold text-slate-900">{row.original.employeeName}</div>
            <div className="text-xs text-slate-500">
              {row.original.employeeCode}
              {row.original.departmentName ? `, ${row.original.departmentName}` : ""}
            </div>
          </div>
        ),
      });
      keep.push(
        {
          id: "added",
          header: "Added",
          cell: ({ row }) => (
            <span className="text-xs text-slate-500">
              {row.original.createdByName ?? "-"}, {formatStamp(row.original.createdAt)}
            </span>
          ),
        },
        {
          id: "actions",
          header: "",
          cell: ({ row }) => (
            <div className="flex justify-end">
              {canRevokeType && canRevoke(row.original.status) && (
                <Button size="sm" variant="outline" onClick={() => onAction(row.original, "revoke")}>
                  Remove
                </Button>
              )}
            </div>
          ),
        }
      );
      return keep;
    }

    if (!mine) {
      cols.unshift({
        id: "employee",
        header: "Employee",
        cell: ({ row }) => (
          <div>
            <div className="text-sm font-semibold text-slate-900">{row.original.employeeName}</div>
            <div className="text-xs text-slate-500">
              {row.original.employeeCode}
              {row.original.departmentName ? `, ${row.original.departmentName}` : ""}
            </div>
          </div>
        ),
      });
      cols.push({
        id: "actions",
        header: "",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="flex justify-end gap-1.5">
              {canDecideType && canDecide(r.status) && (
                <>
                  <Button size="sm" onClick={() => onAction(r, "approve")}>
                    Approve
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => onAction(r, "reject")}>
                    Reject
                  </Button>
                </>
              )}
              {canRevokeType && canRevoke(r.status) && (
                <Button size="sm" variant="outline" onClick={() => onAction(r, "revoke")}>
                  Revoke
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => onOpen(r)}>
                History
              </Button>
            </div>
          );
        },
      });
    } else {
      cols.push({
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" onClick={() => onOpen(row.original)}>
              History
            </Button>
          </div>
        ),
      });
    }
    return cols;
  }, [mine, recordOnly, canDecideType, canRevokeType, onAction, onOpen]);

  return (
    <DataTable
      columns={columns}
      data={items}
      emptyMessage={recordOnly ? "No leave added yet." : "No requests here."}
      serverPagination={{ page, pageSize, total, onPageChange }}
    />
  );
};
