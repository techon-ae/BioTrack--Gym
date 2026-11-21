import React from "react";
import type { CanFn } from "../../auth/lib/permissions";
import { RequestTypeTab } from "./RequestTypeTab";

/**
 * Employee leave on its own page: the leave requests in the viewer's reach, with the kind of leave,
 * and "Add leave" for HR. New leave waits for approval unless the adder has the approve right and switches it on.
 */
export const EmployeeLeaveView: React.FC<{ can: CanFn }> = ({ can }) => (
  <RequestTypeTab
    type="LEAVE"
    mine={false}
    rights={{
      create: can("leave_requests", "create"),
      decide: can("leave_requests", "update"),
      revoke: can("leave_requests", "delete"),
    }}
  />
);
