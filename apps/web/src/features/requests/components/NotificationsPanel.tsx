import React, { useState } from "react";
import { Avatar, Bell, Button, ConfirmDialog, EmptyState, Sheet, SheetContent, SheetDescription, SheetTitle, Skeleton } from "@biometric/ui";
import { REQUEST_MODULE, REQUEST_TYPE_LABEL, RequestType, leaveTypeLabel, type RequestItem } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { useRequestList, useRequestMutations } from "../hooks/useRequests";
import { describeWhen, formatStamp } from "../lib/format";

const PAGE_SIZE = 50;

/** The page that lists each request type in full. */
const TYPE_PAGE: Record<RequestType, string> = { MANUAL_LOG: "manual-logs", LEAVE: "leave", OVERTIME: "overtime", TRAINING: "training", SHIFT_CHANGE: "shift-change" };

/** "casual leave", "manual log": what the person asked for, as read in a sentence. */
const asked = (r: RequestItem) => (r.type === "LEAVE" && r.leaveType ? leaveTypeLabel(r.leaveType) : REQUEST_TYPE_LABEL[r.type]).toLowerCase();

interface NotificationsPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  can: CanFn;
  /** Opens a request type's own page. */
  onOpenPage: (page: string) => void;
}

/** Side panel of what is waiting for this person: one card per pending request, decided right there. */
export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({ open, onOpenChange, can, onOpenPage }) => (
  <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent side="right">
      <header className="border-b border-slate-200 px-5 py-4">
        <SheetTitle className="text-base font-semibold">Notifications</SheetTitle>
        <SheetDescription className="text-xs text-slate-500">Requests waiting for a decision, oldest first.</SheetDescription>
      </header>
      {/* Mounted only while open, so nothing is fetched behind a closed panel. */}
      <NotificationList
        can={can}
        onOpenPage={(page) => {
          onOpenChange(false);
          onOpenPage(page);
        }}
      />
    </SheetContent>
  </Sheet>
);

const NotificationList: React.FC<{ can: CanFn; onOpenPage: (page: string) => void }> = ({ can, onOpenPage }) => {
  const list = useRequestList(false, { status: "PENDING", page: 1, pageSize: PAGE_SIZE });
  const { decide } = useRequestMutations(false);
  const [pending, setPending] = useState<{ row: RequestItem; action: "approve" | "reject" } | null>(null);
  const items = list.data?.items ?? [];
  const approving = pending?.action === "approve";

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      {list.isLoading ? (
        <div className="space-y-3 p-5">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : list.isError ? (
        <p className="m-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {list.error instanceof Error ? list.error.message : "Could not load the notifications."}
        </p>
      ) : items.length === 0 ? (
        <div className="p-5">
          <EmptyState icon={Bell} title="Nothing waiting" description="New requests that need a decision appear here." />
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((r) => {
            const when = describeWhen(r);
            return (
              <li key={r.id} className="flex gap-3 px-5 py-4">
                <Avatar name={r.employeeName} />
                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => onOpenPage(TYPE_PAGE[r.type])} className="text-left text-sm text-slate-700 hover:underline">
                    <span className="font-semibold text-slate-900">{r.employeeName}</span> asked for {asked(r)}
                  </button>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {when.main}
                    {r.type === "LEAVE" ? "" : `, ${when.sub}`}
                  </p>
                  {r.reason && <p className="mt-1.5 line-clamp-3 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">{r.reason}</p>}
                  {r.managerApprovedAt && (
                    <p className="mt-1 text-xs text-emerald-700">Manager approved ({r.managerApprovedByName ?? "-"}), waiting for HR</p>
                  )}
                  <p className="mt-1 text-[11px] text-slate-400">{formatStamp(r.createdAt)}</p>
                  {can(REQUEST_MODULE[r.type], "update") && (
                    <div className="mt-2.5 flex gap-2">
                      <Button size="sm" onClick={() => setPending({ row: r, action: "approve" })}>
                        Approve
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setPending({ row: r, action: "reject" })}>
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {(list.data?.total ?? 0) > PAGE_SIZE && (
        <p className="px-5 py-3 text-xs text-slate-500">
          Showing the {PAGE_SIZE} oldest of {list.data?.total}.
        </p>
      )}

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(o) => !o && setPending(null)}
        title={approving ? "Approve this request?" : "Reject this request?"}
        description={
          pending && (
            <>
              <span className="font-medium text-slate-900">{pending.row.employeeName}</span>, {describeWhen(pending.row).main}.{" "}
              {approving ? "It starts counting at once." : "Nothing else changes. The employee can see that it was rejected."}
            </>
          )
        }
        confirmLabel={approving ? "Approve" : "Reject"}
        variant={approving ? "primary" : "danger"}
        isLoading={decide.isPending}
        onConfirm={() =>
          pending && decide.mutate({ id: pending.row.id, action: pending.action }, { onSettled: () => setPending(null) })
        }
      />
    </div>
  );
};
