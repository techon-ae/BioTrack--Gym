import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Button,
  toast,
} from "@biometric/ui";
import { Copy } from "lucide-react";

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
      toast.success("Secret copied.");
    } catch {
      toast.error("Could not copy. Select the text and copy it manually.");
    }
  };

  return (
    <Dialog open={!!reveal} onOpenChange={(open) => !open && onClose()}>
      <DialogContent dark={false} className="max-w-md">
        <DialogHeader>
          <DialogTitle>Device secret</DialogTitle>
          <DialogDescription>
            Enter this secret on <strong className="text-slate-800">{reveal?.deviceName}</strong> (S/N{" "}
            {reveal?.serialNumber}) so it can send punches. It is shown only once; if you lose it,
            issue a new one.
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <code className="flex-1 break-all font-mono text-sm text-slate-900 select-all">{reveal?.secret}</code>
          <Button variant="outline" size="sm" type="button" onClick={copy} className="text-xs">
            <Copy className="w-3.5 h-3.5 mr-1" />
            Copy
          </Button>
        </div>
        <div className="flex justify-end pt-3 border-t border-slate-100">
          <Button variant="primary" size="sm" type="button" onClick={onClose}>
            I have saved it
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
