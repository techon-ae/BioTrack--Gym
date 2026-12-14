import React from "react";
import { ConfirmDialog } from "@biometric/ui";
import type { MemberRecord } from "@biometric/shared";
import { tr } from "@/i18n";

interface DeleteMemberModalProps {
  member: MemberRecord | null;
  onClose: () => void;
  onConfirm: () => void;
  isLoading: boolean;
}

/** Deleting is for people who never worked (a wrong entry). Anyone with history is ended instead; the server says so. */
export const DeleteMemberModal: React.FC<DeleteMemberModalProps> = ({ member, onClose, onConfirm, isLoading }) => (
  <ConfirmDialog
    open={member !== null}
    onOpenChange={(open) => !open && onClose()}
    title={tr("Delete member")}
    description={
      <>
        {tr("Permanently delete") + " "}
        <strong className="text-slate-800">
          {member?.firstName} {member?.lastName}
        </strong>{" " + tr("({memberCode}). They are also removed from the branch's devices, with their fingerprints and face. Their earlier punches stay in the log as unmatched. This cannot be undone. Anyone with attendance history cannot be deleted; use End employment for them.", { memberCode: member?.memberCode })}
      </>
    }
    confirmLabel={tr("Delete member")}
    isLoading={isLoading}
    onConfirm={onConfirm}
  />
);
