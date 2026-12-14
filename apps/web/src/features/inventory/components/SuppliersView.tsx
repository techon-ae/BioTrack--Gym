import React, { useMemo } from "react";
import { FormSection, Input, type ColumnDef } from "@biometric/ui";
import { SetupListShell } from "@/features/gym-setup/components/SetupListShell";
import type { SetupViewProps } from "@/features/gym-setup/components/setup-view-props";
import { useSuppliers } from "../hooks/useInventory";
import type { SupplierInput, SupplierItem } from "../services/inventory.service";
import { tr } from "@/i18n";

interface Form {
  name: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  taxNumber: string;
  isActive: boolean;
}

const EMPTY: Form = { name: "", contactName: "", phone: "", email: "", address: "", taxNumber: "", isActive: true };

const toForm = (s: SupplierItem): Form => ({
  name: s.name, contactName: s.contactName ?? "", phone: s.phone ?? "", email: s.email ?? "",
  address: s.address ?? "", taxNumber: s.taxNumber ?? "", isActive: s.isActive,
});

function toInput(f: Form): { input: SupplierInput } | { error: string } {
  if (!f.name.trim()) return { error: "Enter a name." };
  if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return { error: "Enter a valid email address." };
  const blank = (v: string) => v.trim() || null;
  return {
    input: {
      name: f.name.trim(), contactName: blank(f.contactName), phone: blank(f.phone), email: blank(f.email),
      address: blank(f.address), taxNumber: blank(f.taxNumber), isActive: f.isActive,
    },
  };
}

/** Companies the gym buys stock from. A supplier with invoices is switched off, not deleted. */
export const SuppliersView: React.FC<SetupViewProps> = ({ can }) => {
  const list = useSuppliers();
  const columns = useMemo<ColumnDef<SupplierItem, unknown>[]>(
    () => [
      { accessorKey: "name", header: tr("Supplier"), cell: ({ row }) => <span className="font-medium text-ink">{row.original.name}</span> },
      { accessorKey: "contactName", header: tr("Contact"), cell: ({ row }) => row.original.contactName ?? "" },
      { accessorKey: "phone", header: tr("Phone"), cell: ({ row }) => row.original.phone ?? "" },
      { accessorKey: "email", header: tr("Email"), cell: ({ row }) => row.original.email ?? "" },
      { accessorKey: "taxNumber", header: tr("Tax number"), cell: ({ row }) => row.original.taxNumber ?? "" },
      { accessorKey: "invoicesCount", header: tr("Invoices") },
    ],
    []
  );
  return (
    <SetupListShell<SupplierItem, Form>
      noun="supplier"
      items={list.items}
      isLoading={list.isLoading}
      columns={columns}
      searchText={(s) => `${s.contactName ?? ""} ${s.phone ?? ""} ${s.email ?? ""} ${s.taxNumber ?? ""}`}
      emptyForm={EMPTY}
      toForm={toForm}
      toInput={toInput}
      withActive={(s, isActive) => ({ ...(toInput(toForm(s)) as { input: SupplierInput }).input, isActive })}
      save={list.save as never}
      remove={list.remove}
      canCreate={can("suppliers", "create")}
      canUpdate={can("suppliers", "update")}
      canDelete={can("suppliers", "delete")}
      dialogSize="md"
      renderForm={(f, set) => (
        <FormSection columns={2}>
          <Input label={tr("Name")} required value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />
          <Input label={tr("Contact person")} value={f.contactName} onChange={(e) => set({ ...f, contactName: e.target.value })} />
          <Input label={tr("Phone")} value={f.phone} onChange={(e) => set({ ...f, phone: e.target.value })} />
          <Input label={tr("Email")} value={f.email} onChange={(e) => set({ ...f, email: e.target.value })} />
          <Input label={tr("Tax number")} value={f.taxNumber} onChange={(e) => set({ ...f, taxNumber: e.target.value })} />
          <Input label={tr("Address")} value={f.address} onChange={(e) => set({ ...f, address: e.target.value })} />
        </FormSection>
      )}
    />
  );
};
