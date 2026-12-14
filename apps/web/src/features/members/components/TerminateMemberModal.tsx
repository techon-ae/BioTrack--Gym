import React from "react";
import { FormDialog, FormField, FormSection, DatePicker } from "@biometric/ui";
import type { MemberRecord } from "@biometric/shared";
import { tr } from "@/i18n";

interface TerminateMemberModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MemberRecord | null;
  endDate: string;
  onEndDateChange: (date: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const TerminateMemberModal: React.FC<TerminateMemberModalProps> = ({
  open,
  onOpenChange,
  member,
  endDate,
  onEndDateChange,
  onSubmit,
  isLoading,
}) => (
  <FormDialog
    open={open}
    onOpenChange={onOpenChange}
    size="sm"
    title={tr("End employment")}
    description={
      <>
        {tr("Record termination for") + " "}
        <strong>
          {member?.firstName} {member?.lastName}
        </strong>{" "}
        ({member?.memberCode}).
      </>
    }
    onSubmit={onSubmit}
    submitLabel={tr("End employment")}
    loadingLabel={tr("Ending...")}
    submitVariant="danger"
    isLoading={isLoading}
  >
    <FormSection columns={1}>
      <FormField label={tr("Effective End Date")} htmlFor="terminate-end-date" required>
        <DatePicker id="terminate-end-date" value={endDate} onChange={(v) => onEndDateChange(v)} required />
      </FormField>

      <div className="text-[11px] text-rose-800 bg-rose-50 p-3 rounded-lg border border-rose-200 space-y-1">
        <p className="font-semibold">{tr("Termination Lifecycle Rules:")}</p>
        <ul className="list-disc ps-4 space-y-0.5">
          <li>{tr("End date cannot be prior to join date ({v}).", { v: member?.joinDate || "N/A" })}</li>
          <li>{tr("No absent days will be generated after the end date.")}</li>
          <li>
            {tr("User ID (")}<strong>{member?.devicePin}</strong>{tr(") will be released and can be reused by new members.")}
          </li>
        </ul>
      </div>
    </FormSection>
  </FormDialog>
);
