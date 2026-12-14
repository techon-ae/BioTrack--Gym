import React from "react";
import { ConfirmDialog } from "@biometric/ui";
import type { MemberRecord } from "@biometric/shared";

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
    title="Delete member"
    description={
      <>
        Permanently delete{" "}
        <strong className="text-slate-800">
          {member?.firstName} {member?.lastName}
        </strong>{" "}
        ({member?.memberCode}). They are also removed from the branch's devices, with their fingerprints and face. Their earlier punches stay in
        the log as unmatched. This cannot be undone. Anyone with attendance history cannot be deleted; use End employment for them.
      </>
    }
    confirmLabel="Delete member"
    isLoading={isLoading}
    onConfirm={onConfirm}
  />
);
