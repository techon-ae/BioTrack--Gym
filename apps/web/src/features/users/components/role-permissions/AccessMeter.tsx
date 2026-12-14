import React from "react";
import { cn } from "@biometric/ui";
import { type ActionFlags, type CrudAction } from "@biometric/shared";
import { tr } from "@/i18n";

const ACTION_LABEL: Record<CrudAction, string> = {
  read: "Read",
  create: "Create",
  update: "Update",
  delete: "Delete",
};

/** Display order: the right people reach for first comes first. */
const METER_ORDER: CrudAction[] = ["read", "create", "update", "delete"];
const BAR_HEIGHT = ["h-2", "h-2.5", "h-3", "h-3.5"];

/** Four small bars, one per right, lit when the right is granted. */
export const AccessMeter: React.FC<{ flags: ActionFlags; className?: string }> = ({ flags, className }) => {
  const granted = METER_ORDER.filter((action) => flags[action]).map((action) => tr(ACTION_LABEL[action]));
  return (
    <span
      className={cn("inline-flex items-end gap-0.5", className)}
      role="img"
      aria-label={granted.length ? tr("Allowed: {v}", { v: granted.join(", ") }) : tr("Nothing allowed")}
    >
      {METER_ORDER.map((action, index) => (
        <span
          key={action}
          className={cn(
            "w-1.5 rounded-sm transition-colors",
            BAR_HEIGHT[index],
            flags[action] ? "bg-blue-600" : "bg-slate-200",
          )}
        />
      ))}
    </span>
  );
};
