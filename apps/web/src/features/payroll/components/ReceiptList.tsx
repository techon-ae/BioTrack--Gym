import React, { useRef } from "react";
import { Button, Skeleton, toast } from "@biometric/ui";
import { ATTACHMENT_ACCEPT, MAX_ATTACHMENTS_PER_REQUEST, MAX_ATTACHMENT_BYTES } from "@biometric/shared";
import { usePayrollReceipts, useReceiptMutations } from "../hooks/usePayrollEntries";
import { payrollApi } from "../services/payroll.service";

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/** Receipts of one reimbursement: download any; add or remove while its month is open. */
export const ReceiptList: React.FC<{ entryId: string; canChange: boolean }> = ({ entryId, canChange }) => {
  const files = usePayrollReceipts(entryId);
  const { add, remove } = useReceiptMutations(entryId);
  const picker = useRef<HTMLInputElement>(null);
  const items = files.data ?? [];

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-ink-1">Receipts</p>
        {canChange && items.length < MAX_ATTACHMENTS_PER_REQUEST && (
          <>
            <input
              ref={picker}
              type="file"
              accept={ATTACHMENT_ACCEPT}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                if (file.size > MAX_ATTACHMENT_BYTES) toast.error("The file is larger than 5 MB.");
                else add.mutate(file);
              }}
            />
            <Button type="button" size="sm" variant="outline" disabled={add.isPending} onClick={() => picker.current?.click()}>
              {add.isPending ? "Uploading..." : "Add receipt"}
            </Button>
          </>
        )}
      </div>
      {files.isLoading ? (
        <Skeleton className="h-10 w-full rounded-lg" />
      ) : files.isError ? (
        <p className="text-sm text-rose-700">Could not load the receipts.</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-ink-3">{canChange ? "None yet. PDF, JPEG or PNG, up to 5 MB." : "None."}</p>
      ) : (
        <ul className="space-y-1.5">
          {items.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <a href={payrollApi.receiptUrl(entryId, f.id)} className="min-w-0 truncate font-medium text-ink-1 hover:underline">
                {f.fileName}
              </a>
              <span className="flex shrink-0 items-center gap-2 text-xs text-ink-3">
                {size(f.size)}
                {canChange && (
                  <Button type="button" size="sm" variant="ghost" disabled={remove.isPending} onClick={() => remove.mutate(f.id)}>
                    Remove
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
