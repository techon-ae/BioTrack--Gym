import React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@biometric/ui";
import type { CanFn } from "../../auth/lib/permissions";
import { FormulasTab } from "./FormulasTab";
import { OneOffTab } from "./OneOffTab";
import { RunsTab } from "./RunsTab";
import { SalariesTab } from "./SalariesTab";
import { SalaryReportsTab } from "./SalaryReportsTab";

interface PayrollViewProps {
  can: CanFn;
  onOpen: (page: string) => void;
}

/** Payroll: each person's salary, the formulas, and the pay worked out month by month. */
export const PayrollView: React.FC<PayrollViewProps> = ({ can, onOpen }) => (
  <Tabs defaultValue="salaries">
    <TabsList aria-label="Payroll view">
      <TabsTrigger value="salaries">Salaries</TabsTrigger>
      <TabsTrigger value="formulas">Formulas</TabsTrigger>
      <TabsTrigger value="one-off">One-off pay</TabsTrigger>
      <TabsTrigger value="runs">Monthly pay</TabsTrigger>
      <TabsTrigger value="reports">Reports</TabsTrigger>
    </TabsList>
    <TabsContent value="salaries" className="pt-5">
      <SalariesTab can={can} onOpen={onOpen} />
    </TabsContent>
    <TabsContent value="formulas" className="pt-5">
      <FormulasTab can={can} />
    </TabsContent>
    <TabsContent value="one-off" className="pt-5">
      <OneOffTab can={can} />
    </TabsContent>
    <TabsContent value="runs" className="pt-5">
      <RunsTab can={can} />
    </TabsContent>
    <TabsContent value="reports" className="pt-5">
      <SalaryReportsTab />
    </TabsContent>
  </Tabs>
);
