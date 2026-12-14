import React from "react";
import { Button, FormDialog, FormSection, toast } from "@biometric/ui";
import { Copy } from "lucide-react";
import { tr } from "@/i18n";

export interface DeviceSecretReveal {
  deviceName: string;
  serialNumber: string;
  secret: string;
}

interface DeviceSecretModalProps {
  reveal: DeviceSecretReveal | null;
  onClose: () => void;
}

/** Shows a device secret exactly once; only its hash is stored on the server. */
export const DeviceSecretModal: React.FC<DeviceSecretModalProps> = ({ reveal, onClose }) => {
  const copy = async () => {
    if (!reveal) return;
    try {
      await navigator.clipboard.writeText(reveal.secret);
      toast.success(tr("Secret copied."));
    } catch {
      toast.error(tr("Could not copy. Select the text and copy it manually."));
    }
  };

  return (
    <FormDialog
      open={!!reveal}
      onOpenChange={(open) => !open && onClose()}
      size="sm"
      title={tr("Device secret")}
      description={
        <>
          {tr("Enter this secret on") + " "}<strong className="text-slate-800">{reveal?.deviceName}</strong>{" " + tr("(S/N {serialNumber}) so it can send punches. It is shown only once; if you lose it, issue a new one.", { serialNumber: reveal?.serialNumber })}
        </>
      }
      footer={
        <Button variant="primary" size="sm" type="button" onClick={onClose}>
          {tr("I have saved it")}
        </Button>
      }
    >
      <FormSection columns={1}>
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <code className="flex-1 break-all font-mono text-sm text-slate-900 select-all">{reveal?.secret}</code>
          <Button variant="outline" size="sm" type="button" onClick={copy} className="text-xs">
            <Copy className="w-3.5 h-3.5 me-1" />
            {tr("Copy")}
          </Button>
        </div>
      </FormSection>
    </FormDialog>
  );
};
