import React, { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Combobox, FormDialog, FormField, Input, toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { tr } from "@/i18n";
import { usePagedOptions } from "@/lib/usePagedOptions";
import { punchesApi } from "../services/punches.service";

interface ManualEntranceDialogProps {
  open: boolean;
  onClose: () => void;
  /** A member picked beforehand (from the members list); the person can still change it. */
  member?: { id: string; label: string } | null;
}

/** Local "YYYY-MM-DDTHH:mm" for a datetime-local box. */
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** Manual entrance: the desk adds a check-in for a member the terminal did not record. */
export const ManualEntranceDialog: React.FC<ManualEntranceDialogProps> = ({ open, onClose, member }) => {
  const client = useQueryClient();
  const [memberId, setMemberId] = useState("");
  const [memberLabel, setMemberLabel] = useState("");
  const [at, setAt] = useState(() => localInput(new Date()));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && member) {
      setMemberId(member.id);
      setMemberLabel(member.label);
    }
  }, [open, member]);

  const options = usePagedOptions(["punches", "member-options"], punchesApi.memberOptions, { enabled: open });

  const save = useMutation({
    mutationFn: () => punchesApi.addManual({ memberId, punchedAt: new Date(at).toISOString() }),
    onSuccess: (res) => {
      void client.invalidateQueries({ queryKey: ["punches"] });
      // The desk learns at once if this person should not be coming in (wrong day, expired, over the limit).
      if (res.warning) toast.warning(tr("Check-in added, but: {reason}", { reason: tr(res.warning) }));
      else toast.success(tr("Check-in added."));
      setMemberId("");
      setMemberLabel("");
      setAt(localInput(new Date()));
      onClose();
    },
    onError: (err) => setError(errorMessage(err, tr("Could not add the check-in."))),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberId) return setError(tr("Pick a member."));
    if (!at || Number.isNaN(new Date(at).getTime())) return setError(tr("Enter the time they came in."));
    setError(null);
    save.mutate();
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setError(null);
          onClose();
        }
      }}
      title={tr("Manual entrance")}
      description={tr("Add a check-in by hand, for a member the machine did not record.")}
      size="sm"
      onSubmit={submit}
      submitLabel={tr("Add check-in")}
      loadingLabel={tr("Saving...")}
      isLoading={save.isPending}
    >
      <div className="space-y-4">
        <FormField label={tr("Member")} required>
          <Combobox
            options={options.items.map((m) => ({ value: m.id, label: m.name }))}
            value={memberId}
            selectedLabel={memberLabel}
            onChange={(value, option) => {
              setMemberId(value);
              setMemberLabel(option?.label ?? "");
            }}
            onSearchChange={options.onSearchChange}
            isLoading={options.isLoading}
            hasMore={options.hasMore}
            onLoadMore={options.loadMore}
            isLoadingMore={options.isLoadingMore}
            placeholder={tr("Search name, code or phone")}
          />
        </FormField>
        <FormField label={tr("Came in at")} required>
          <Input type="datetime-local" value={at} max={localInput(new Date())} onChange={(e) => setAt(e.target.value)} />
        </FormField>
        {error && <p className="text-[13px] text-bad">{error}</p>}
      </div>
    </FormDialog>
  );
};
