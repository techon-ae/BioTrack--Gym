import React from "react";
import { Button, Card, EmptyState, Wallet } from "@biometric/ui";
import type { CanFn } from "../../auth/lib/permissions";

interface PayrollViewProps {
  can: CanFn;
  onOpen: (page: string) => void;
}

/** The Payroll page. Salaries are not stored yet, so it only points to the attendance totals for pay. */
export const PayrollView: React.FC<PayrollViewProps> = ({ can, onOpen }) => (
  <Card>
    <EmptyState
      icon={Wallet}
      title="Salary setup is not available yet"
      description="The month's payable days, required time and overtime are in the Payroll attendance report."
      action={
        can("reports", "read") && (
          <Button onClick={() => onOpen("reports/summary_payroll")}>Open Payroll attendance</Button>
        )
      }
    />
  </Card>
);
