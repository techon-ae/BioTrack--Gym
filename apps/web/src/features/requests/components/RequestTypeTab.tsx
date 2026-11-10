import React, { useCallback, useState } from "react";
import { Button, ConfirmDialog, FormField, Input, Plus, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import { REQUEST_TYPE_LABEL, type RequestItem, type RequestType } from "@biometric/shared";
import { useRequestList, useRequestMutations } from "../hooks/useRequests";
import type { StatusFilter } from "../services/requests.service";
import { describeWhen } from "../lib/format";
import { RequestTable, type RowAction } from "./RequestTable";
import { RequestFormDialog } from "./RequestFormDialog";
import { RequestHistoryDialog } from "./RequestHistoryDialog";

const PAGE_SIZE = 25;
const STATUSES: { value: StatusFilter; label: string }[] = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "REVOKED", label: "Revoked" },
  { value: "ALL", label: "All" },
];

const CONFIRM: Record<RowAction, { title: string; text: string; label: string; variant: "primary" | "danger" }> = {
  approve: {
    title: "Approve this request?",
    text: "It starts counting at once. A manual log adds a manual punch to the punch log.",
    label: "Approve",
    variant: "primary",
  },
  reject: {
    title: "Reject this request?",
    text: "Nothing else changes. The employee can see that it was rejected.",
    label: "Reject",
    variant: "danger",
  },
  revoke: {
    title: "Revoke this approval?",
    text: "It stops counting and the affected days are recalculated. A manual punch stays in the log, marked as revoked.",
    label: "Revoke",
    variant: "danger",
  },
};

export interface TypeRights {
  create: boolean;
  decide: boolean;
  revoke: boolean;
}

/** One request type: status filter, list, Add form and decisions. */
export const RequestTypeTab: React.FC<{ type: RequestType; mine: boolean; rights: TypeRights }> = ({
  type,
  mine,
  rights,
}) => {
  const [status, setStatus] = useState<StatusFilter>(mine ? "ALL" : "PENDING");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [pending, setPending] = useState<{ row: RequestItem; action: RowAction } | null>(null);
  const [note, setNote] = useState("");

  const list = useRequestList(mine, { type, status, page, pageSize: PAGE_SIZE });
  const { create, decide } = useRequestMutations(mine);

  const onAction = useCallback((row: RequestItem, action: RowAction) => {
    setNote("");
    setPending({ row, action });
  }, []);
  const onOpen = useCallback((row: RequestItem) => setOpenId(row.id), []);

  const confirm = pending ? CONFIRM[pending.action] : null;
  const label = REQUEST_TYPE_LABEL[type].toLowerCase();

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ToggleGroup
          type="single"
          value={status}
          onValueChange={(v) => {
            if (!v) return;
            setStatus(v as StatusFilter);
            setPage(1);
          }}
          aria-label="Show requests by status"
        >
          {STATUSES.map((s) => (
            <ToggleGroupItem key={s.value} value={s.value} className="px-3 py-1.5">
              {s.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {(mine || rights.create) && (
          <Button size="sm" onClick={() => setFormOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            {mine ? `Request ${label}` : `Add ${label}`}
          </Button>
        )}
      </div>

      {list.isError ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {list.error instanceof Error ? list.error.message : "Could not load the requests."}
        </p>
      ) : (
        <RequestTable
          items={list.data?.items ?? []}
          total={list.data?.total ?? 0}
          page={page}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          mine={mine}
          canDecideType={rights.decide}
          canRevokeType={rights.revoke}
          onAction={onAction}
          onOpen={onOpen}
        />
      )}

      <RequestFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        type={type}
        mine={mine}
        canAutoApprove={rights.decide}
        isSaving={create.isPending}
        onSubmit={(payload) => create.mutate(payload, { onSuccess: () => setFormOpen(false) })}
      />

      <RequestHistoryDialog id={openId} mine={mine} onClose={() => setOpenId(null)} />

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title={confirm?.title ?? ""}
        description={
          pending && (
            <>
              <span className="font-medium text-slate-900">{pending.row.employeeName}</span>,{" "}
              {describeWhen(pending.row).main}. {confirm?.text}
            </>
          )
        }
        confirmLabel={confirm?.label}
        variant={confirm?.variant}
        isLoading={decide.isPending}
        onConfirm={() =>
          pending &&
          decide.mutate(
            { id: pending.row.id, action: pending.action, note: note.trim() || undefined },
            // A 409 (someone else decided first) also closes the dialog; the list reloads.
            { onSettled: () => setPending(null) }
          )
        }
      >
        {pending && pending.action !== "approve" && (
          <FormField label="Note" htmlFor="decision-note" hint="Optional. Saved in the history.">
            <Input
              id="decision-note"
              value={note}
              maxLength={500}
              placeholder={pending.action === "reject" ? "Why it was rejected" : "Why it was revoked"}
              onChange={(e) => setNote(e.target.value)}
            />
          </FormField>
        )}
      </ConfirmDialog>
    </div>
  );
};
