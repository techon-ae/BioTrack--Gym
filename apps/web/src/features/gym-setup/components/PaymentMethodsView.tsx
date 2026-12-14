import React, { useMemo } from "react";
import { FormSection, Input, Select, type ColumnDef } from "@biometric/ui";
import { PAYMENT_METHOD_KINDS, PAYMENT_METHOD_KIND_LABEL, type PaymentMethodKind } from "@biometric/shared";
import { useSetupList } from "../hooks/useSetupList";
import type { PaymentMethodInput, PaymentMethodItem } from "../services/gym-setup.service";
import { SetupListShell } from "./SetupListShell";
import type { SetupViewProps } from "./setup-view-props";

interface MethodForm {
  name: string;
  kind: PaymentMethodKind;
  sortOrder: string;
  isActive: boolean;
}

const toForm = (m: PaymentMethodItem): MethodForm => ({ name: m.name, kind: m.kind, sortOrder: String(m.sortOrder), isActive: m.isActive });

function toInput(f: MethodForm): { input: PaymentMethodInput } | { error: string } {
  if (!f.name.trim()) return { error: "Enter a name." };
  if (!/^\d+$/.test(f.sortOrder.trim())) return { error: "Order must be a whole number." };
  return { input: { name: f.name.trim(), kind: f.kind, sortOrder: Number(f.sortOrder), isActive: f.isActive } };
}

/** Ways members pay (cash, card, transfer...). Lower order shows first in pickers. */
export const PaymentMethodsView: React.FC<SetupViewProps> = ({ can }) => {
  const list = useSetupList("paymentMethods");
  const columns = useMemo<ColumnDef<PaymentMethodItem, unknown>[]>(
    () => [
      { accessorKey: "name", header: "Method", cell: ({ row }) => <span className="font-medium text-ink">{row.original.name}</span> },
      { id: "kind", header: "Kind", cell: ({ row }) => PAYMENT_METHOD_KIND_LABEL[row.original.kind] },
      { accessorKey: "sortOrder", header: "Order" },
      { accessorKey: "paymentsCount", header: "Payments" },
    ],
    []
  );

  return (
    <SetupListShell<PaymentMethodItem, MethodForm>
      noun="payment method"
      items={list.items}
      isLoading={list.isLoading}
      columns={columns}
      searchText={(m) => PAYMENT_METHOD_KIND_LABEL[m.kind]}
      emptyForm={{ name: "", kind: "CASH", sortOrder: "0", isActive: true }}
      toForm={toForm}
      toInput={toInput}
      withActive={(m, isActive) => ({ name: m.name, kind: m.kind, sortOrder: m.sortOrder, isActive })}
      save={list.save as never}
      remove={list.remove}
      canCreate={can("payment_methods", "create")}
      canUpdate={can("payment_methods", "update")}
      canDelete={can("payment_methods", "delete")}
      renderForm={(f, set) => (
        <FormSection>
          <Input label="Name" required value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />
          <Select label="Kind" value={f.kind} onChange={(e) => set({ ...f, kind: e.target.value as PaymentMethodKind })}>
            {PAYMENT_METHOD_KINDS.map((k) => (
              <option key={k} value={k}>{PAYMENT_METHOD_KIND_LABEL[k]}</option>
            ))}
          </Select>
          <Input label="Order" inputMode="numeric" value={f.sortOrder} onChange={(e) => set({ ...f, sortOrder: e.target.value })} />
        </FormSection>
      )}
    />
  );
};
