import React from "react";
import { PageHeader } from "@biometric/ui";
import { AlertLogTable } from "./AlertLogTable";
import { AlertSettingsForm } from "./AlertSettingsForm";

interface AlertsViewProps {
  canEdit: boolean;
}

export const AlertsView: React.FC<AlertsViewProps> = ({ canEdit }) => (
  <div className="space-y-6">
    <PageHeader
      title="Alerts"
      description="Set when late, early leave or absence counts trigger an email, and review what was sent."
    />
    <AlertSettingsForm canEdit={canEdit} />
    <AlertLogTable />
  </div>
);
