import React from "react";
import { FormDialog, FormSection, Select } from "@biometric/ui";
import type { MemberRecord } from "@biometric/shared";
import type { BranchItem } from "../../organization/services/organization.service";
import { tr } from "@/i18n";

interface TransferMemberModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MemberRecord | null;
  transferData: { branchId: string };
  onDataChange: (data: { branchId: string }) => void;
  branchesList: BranchItem[];
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const TransferMemberModal: React.FC<TransferMemberModalProps> = ({
  open,
  onOpenChange,
  member,
  transferData,
  onDataChange,
  branchesList,
  onSubmit,
  isLoading,
}) => (
  <FormDialog
    open={open}
    onOpenChange={onOpenChange}
    size="sm"
    title={tr("Transfer member")}
    description={
      <>
        {tr("Transferring") + " "}
        <strong>
          {member?.firstName} {member?.lastName}
        </strong>{" " + tr("({memberCode}). Past attendance stays under the old branch.", { memberCode: member?.memberCode })}
      </>
    }
    onSubmit={onSubmit}
    submitLabel={tr("Transfer member")}
    loadingLabel={tr("Transferring...")}
    isLoading={isLoading}
  >
    <FormSection columns={1}>
      <Select
        label={tr("Target Branch *")}
        value={transferData.branchId}
        required
        onChange={(e) => onDataChange({ branchId: e.target.value })}
      >
        {branchesList.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </Select>
    </FormSection>
  </FormDialog>
);
