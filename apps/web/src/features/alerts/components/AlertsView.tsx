import React from "react";
import { Button } from "@biometric/ui";
import { AlertLogTable } from "./AlertLogTable";

interface AlertsViewProps {
  /** Opens Rules & Holidays, where the limits and the sending day are set. */
  onOpenRules?: () => void;
}

export const AlertsView: React.FC<AlertsViewProps> = ({ onOpenRules }) => (
  <div className="space-y-4">
    {onOpenRules && (
      <p className="text-xs text-slate-500">
        Limits and the sending day are set in{" "}
        <Button variant="ghost" size="sm" className="h-auto p-0 text-xs underline" onClick={onOpenRules}>
          Rules &amp; Holidays
        </Button>
        .
      </p>
    )}
    <AlertLogTable />
  </div>
);
