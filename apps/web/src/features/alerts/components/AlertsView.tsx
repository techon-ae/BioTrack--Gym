import React from "react";
import type { Role } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { AlertLogTable } from "./AlertLogTable";
import { AlertSettings } from "./AlertSettings";

/** The alert limits and sending day (per rule set), then the log of the alerts that were sent. */
export const AlertsView: React.FC<{ can: CanFn; userRole?: Role | string }> = ({ can, userRole }) => (
  <div className="space-y-6">
    <AlertSettings can={can} userRole={userRole} />
    <AlertLogTable />
  </div>
);
