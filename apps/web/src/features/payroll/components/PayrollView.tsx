import React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@biometric/ui";
import type { CanFn } from "../../auth/lib/permissions";
import { FormulasTab } from "./FormulasTab";
import { SalariesTab } from "./SalariesTab";

interface PayrollViewProps {
  can: CanFn;
  onOpen: (page: string) => void;
}

/** Payroll: each person's salary, and the formulas that will work out pay. */
export const PayrollView: React.FC<PayrollViewProps> = ({ can, onOpen }) => (
  <Tabs defaultValue="salaries">
    <TabsList aria-label="Payroll view">
      <TabsTrigger value="salaries">Salaries</TabsTrigger>
      <TabsTrigger value="formulas">Formulas</TabsTrigger>
    </TabsList>
    <TabsContent value="salaries" className="pt-5">
      <SalariesTab can={can} onOpen={onOpen} />
    </TabsContent>
    <TabsContent value="formulas" className="pt-5">
      <FormulasTab can={can} />
    </TabsContent>
  </Tabs>
);
