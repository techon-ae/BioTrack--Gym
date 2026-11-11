import React from "react";
import {
  Badge,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Skeleton,
} from "@biometric/ui";
import { REQUEST_TYPE_LABEL, type RequestAction } from "@biometric/shared";
import { useRequestDetail } from "../hooks/useRequests";
import { describeWhen, formatStamp } from "../lib/format";
import { STATUS_BADGE } from "./RequestTable";

const ACTION_LABEL: Record<RequestAction, string> = {
  CREATED: "Added",
  AUTO_APPROVED: "Approved straight away",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  REVOKED: "Revoked",
};

const DOT: Record<RequestAction, string> = {
  CREATED: "bg-slate-400",
  AUTO_APPROVED: "bg-emerald-500",
  APPROVED: "bg-emerald-500",
  REJECTED: "bg-rose-500",
  REVOKED: "bg-slate-500",
};

/** One request: what it is for, and every step taken on it, oldest first. */
export const RequestHistoryDialog: React.FC<{ id: string | null; mine: boolean; onClose: () => void }> = ({
  id,
  mine,
  onClose,
}) => {
  const { data, isLoading } = useRequestDetail(id, mine);
  const when = data ? describeWhen(data) : null;

  return (
    <Dialog open={id !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{data ? `${REQUEST_TYPE_LABEL[data.type]}: ${data.employeeName}` : "Request"}</DialogTitle>
          <DialogDescription>Every step on this request, oldest first. History cannot be changed.</DialogDescription>
        </DialogHeader>

        {isLoading || !data || !when ? (
          <Skeleton className="mt-4 h-40 w-full rounded-xl" />
        ) : (
          <div className="mt-4 space-y-5">
            <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2 rounded-xl bg-slate-50 p-4 text-sm">
              <dt className="text-slate-500">When</dt>
              <dd className="text-slate-900">
                {when.main} <span className="text-slate-500">({when.sub})</span>
              </dd>
              <dt className="text-slate-500">Status</dt>
              <dd>
                <Badge variant={STATUS_BADGE[data.status].variant}>{STATUS_BADGE[data.status].label}</Badge>
              </dd>
              <dt className="text-slate-500">Reason</dt>
              <dd className="text-slate-900">{data.reason || "-"}</dd>
              <dt className="text-slate-500">Branch</dt>
              <dd className="text-slate-900">
                {data.branchName} <span className="text-slate-500">({data.timezone})</span>
              </dd>
            </dl>

            <ol className="space-y-3">
              {data.history.map((h) => (
                <li key={h.id} className="flex gap-3">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[h.action]}`} />
                  <div className="text-sm">
                    <p className="font-medium text-slate-900">
                      {ACTION_LABEL[h.action]} <span className="font-normal text-slate-500">by {h.byName ?? "-"}</span>
                    </p>
                    <p className="text-xs text-slate-500">{formatStamp(h.createdAt)}</p>
                    {h.note && <p className="mt-1 rounded-lg bg-slate-50 px-2.5 py-1.5 text-slate-700">{h.note}</p>}
                  </div>
                </li>
              ))}
            </ol>

            {data.type === "MANUAL_LOG" && data.status === "REVOKED" && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                The manual punch stays in the punch log marked as revoked, and no longer counts towards attendance.
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
