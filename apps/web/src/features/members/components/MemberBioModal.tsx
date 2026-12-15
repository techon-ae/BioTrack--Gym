import React, { useState } from "react";
import { FormDialog, Button } from "@biometric/ui";
import type { MemberRecord } from "@biometric/shared";
import { tr } from "@/i18n";

interface MemberBioModalProps {
  member: MemberRecord | null;
  onClose: () => void;
}

export const MemberBioModal: React.FC<MemberBioModalProps> = ({ member, onClose }) => {
  if (!member) return null;

  return (
    <FormDialog
      open
      size="sm"
      onOpenChange={(o) => !o && onClose()}
      title={tr("Biometrics")}
      description={tr("{name} ({code})", { name: member.firstName, code: member.memberCode })}
    >
      <div className="space-y-3 py-4">
        <p className="text-sm text-ink-2">{tr("Enroll fingerprints and face templates on the biometric devices.")}</p>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" disabled>
            {tr("Enroll fingerprint")}
          </Button>
          <Button variant="secondary" size="sm" disabled>
            {tr("Enroll face")}
          </Button>
        </div>
        <p className="text-xs text-ink-3 mt-4">{tr("Note: These features are not yet available.")}</p>
      </div>
    </FormDialog>
  );
};
