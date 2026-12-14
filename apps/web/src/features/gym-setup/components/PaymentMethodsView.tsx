import React, { useMemo } from "react";
import { FormSection, Input, Select, type ColumnDef } from "@biometric/ui";
import { PAYMENT_METHOD_KINDS, PAYMENT_METHOD_KIND_LABEL, type PaymentMethodKind } from "@biometric/shared";
import { useSetupList } from "../hooks/useSetupList";
import type { PaymentMethodInput, PaymentMethodItem } from "../services/gym-setup.service";
import { SetupListShell } from "./SetupListShell";
import type { SetupViewProps } from "./setup-view-props";
import { tr } from "@/i18n";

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
// "Online" alone already means a connected device in Arabic, so the payment kind says more.
const kindLabel = (kind: keyof typeof PAYMENT_METHOD_KIND_LABEL) =>
  kind === "ONLINE" ? tr("Online payment") : tr(PAYMENT_METHOD_KIND_LABEL[kind]);

export const PaymentMethodsView: React.FC<SetupViewProps> = ({ can }) => {
  const list = useSetupList("paymentMethods");
  const columns = useMemo<ColumnDef<PaymentMethodItem, unknown>[]>(
    () => [
      { accessorKey: "name", header: tr("Method"), cell: ({ row }) => <span className="font-medium text-ink">{row.original.name}</span> },
      { id: "kind", header: tr("Kind"), cell: ({ row }) => kindLabel(row.original.kind) },
      { accessorKey: "sortOrder", header: tr("Order") },
      { accessorKey: "paymentsCount", header: tr("Payments") },
    ],
    []
  );

  return (
    <SetupListShell<PaymentMethodItem, MethodForm>
      noun="payment method"
      items={list.items}
      isLoading={list.isLoading}
      columns={columns}
      searchText={(m) => kindLabel(m.kind)}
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
          <Input label={tr("Name")} required value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />
          <Select label={tr("Kind")} value={f.kind} onChange={(e) => set({ ...f, kind: e.target.value as PaymentMethodKind })}>
            {PAYMENT_METHOD_KINDS.map((k) => (
              <option key={k} value={k}>{kindLabel(k)}</option>
            ))}
          </Select>
          <Input label={tr("Order")} inputMode="numeric" value={f.sortOrder} onChange={(e) => set({ ...f, sortOrder: e.target.value })} />
        </FormSection>
      )}
    />
  );
};
