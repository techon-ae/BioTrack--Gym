import React, { useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Skeleton, toast } from "@biometric/ui";
import { ATTACHMENT_ACCEPT, MAX_ATTACHMENTS_PER_REQUEST, MAX_ATTACHMENT_BYTES, type RequestAttachmentItem } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { requestsApi } from "../services/requests.service";

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/** Files on one request: download any; add or remove while it is still pending. */
export const RequestAttachments: React.FC<{ requestId: string; mine: boolean; pending: boolean }> = ({ requestId, mine, pending }) => {
  const queryClient = useQueryClient();
  const key = ["requests", "attachments", requestId, mine] as const;
  const files = useQuery({ queryKey: key, queryFn: () => requestsApi.attachments(requestId, mine) });
  const picker = useRef<HTMLInputElement>(null);
  const done = (data: RequestAttachmentItem[], message: string) => {
    queryClient.setQueryData(key, data);
    toast.success(message);
  };
  const add = useMutation({
    mutationFn: (file: File) => requestsApi.addAttachment(requestId, file, mine),
    onSuccess: (data) => done(data, "File attached."),
    onError: (err) => toast.error(errorMessage(err, "Could not attach the file.")),
  });
  const remove = useMutation({
    mutationFn: (id: string) => requestsApi.removeAttachment(requestId, id, mine),
    onSuccess: (data) => done(data, "File removed."),
    onError: (err) => toast.error(errorMessage(err, "Could not remove the file.")),
  });
  const items = files.data ?? [];

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-900">Attachments</p>
        {pending && items.length < MAX_ATTACHMENTS_PER_REQUEST && (
          <>
            {/* The native file picker, opened by the button. */}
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
              {add.isPending ? "Uploading..." : "Attach file"}
            </Button>
          </>
        )}
      </div>
      {files.isLoading ? (
        <Skeleton className="h-10 w-full rounded-lg" />
      ) : files.isError ? (
        <p className="text-sm text-rose-700">Could not load the files.</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-slate-500">{pending ? "None yet. PDF, JPEG or PNG, up to 5 MB." : "None."}</p>
      ) : (
        <ul className="space-y-1.5">
          {items.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <a href={requestsApi.attachmentUrl(requestId, f.id, mine)} className="min-w-0 truncate font-medium text-slate-900 hover:underline">
                {f.fileName}
              </a>
              <span className="flex shrink-0 items-center gap-2 text-xs text-slate-500">
                {size(f.size)}, {f.uploadedByName ?? "-"}
                {pending && (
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
