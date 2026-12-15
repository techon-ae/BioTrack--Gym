import React from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { FormDialog } from "@biometric/ui";
import { tr } from "@/i18n";
import type { BatchResult } from "../services/access-control.service";

interface Props {
  result: BatchResult | null;
  title: string;
  onClose: () => void;
}

/** What happened on each device after "Send to devices" or "Sync members": one line per device. */
export const BatchResultDialog: React.FC<Props> = ({ result, title, onClose }) => {
  if (!result) return null;
  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title={title} description={result.message} hideFooter>
      <ul className="space-y-2">
        {result.devices.map((d) => (
          <li key={d.deviceId} className="flex gap-2 text-sm">
            {d.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden="true" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-bad" aria-hidden="true" />}
            <span>
              <span className="font-medium text-ink">{d.name}</span>
              <span className="block text-ink-2">{d.message}</span>
            </span>
          </li>
        ))}
        {result.devices.length === 0 && <li className="text-sm text-ink-2">{tr("There are no devices.")}</li>}
      </ul>
    </FormDialog>
  );
};
