import React from "react";
import { Badge } from "@biometric/ui";
import type { MessageTarget, TargetType } from "../services/messages.service";

const TARGET_LABEL: Record<TargetType, string> = {
  BRANCH: "Branch",
  DEPARTMENT: "Dept",
  DESIGNATION: "Role",
  EMPLOYEE: "Employee",
};

interface MessageTargetListProps {
  targets: MessageTarget[];
  /** Show this many chips, then "+N more". */
  max?: number;
}

/** Chips naming who a message is aimed at. */
export const MessageTargetList: React.FC<MessageTargetListProps> = ({ targets, max }) => {
  const shown = max ? targets.slice(0, max) : targets;
  const hidden = targets.length - shown.length;

  return (
    <div className="flex flex-wrap gap-1">
      {shown.map((t) => (
        <Badge key={`${t.type}-${t.id}`} variant="neutral" size="sm">
          {TARGET_LABEL[t.type]}: {t.name}
        </Badge>
      ))}
      {hidden > 0 && (
        <Badge variant="neutral" size="sm">
          +{hidden} more
        </Badge>
      )}
    </div>
  );
};
