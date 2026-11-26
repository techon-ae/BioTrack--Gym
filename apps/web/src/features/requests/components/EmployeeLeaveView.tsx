import React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@biometric/ui";
import type { CanFn } from "../../auth/lib/permissions";
import { LeaveBalancesView } from "../../leave/components/LeaveBalancesView";
import { RequestTypeTab } from "./RequestTypeTab";

/**
 * Employee leave on its own page: the leave requests in the viewer's reach, with the kind of leave,
 * and "Add leave" for HR. New leave waits for approval unless the adder has the approve right and switches it on.
 * The Balances tab shows what each person has left this year; HR sets the yearly allowances there.
 */
export const EmployeeLeaveView: React.FC<{ can: CanFn }> = ({ can }) => (
  <Tabs defaultValue="requests">
    <TabsList aria-label="Leave view">
      <TabsTrigger value="requests">Requests</TabsTrigger>
      <TabsTrigger value="balances">Balances</TabsTrigger>
    </TabsList>
    <TabsContent value="requests" className="pt-5">
      <RequestTypeTab
        type="LEAVE"
        mine={false}
        rights={{
          create: can("leave_requests", "create"),
          decide: can("leave_requests", "update"),
          revoke: can("leave_requests", "delete"),
        }}
      />
    </TabsContent>
    <TabsContent value="balances" className="pt-5">
      <LeaveBalancesView canEdit={can("leave_requests", "update")} />
    </TabsContent>
  </Tabs>
);
