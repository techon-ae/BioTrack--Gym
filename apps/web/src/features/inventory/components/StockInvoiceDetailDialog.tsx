import React from "react";
import { useQuery } from "@tanstack/react-query";
import { FormDialog, Skeleton } from "@biometric/ui";
import { INVOICE_KIND_LABEL, INVOICE_STATUS_LABEL, quantityText } from "@biometric/shared";
import { inventoryKeys } from "../hooks/useInventory";
import { stockInvoicesApi } from "../services/inventory.service";

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex justify-between gap-4 py-1.5 text-sm border-b border-line last:border-0">
    <span className="text-ink-3">{label}</span>
    <span className="text-ink text-right">{children}</span>
  </div>
);

/** One invoice: the head, the lines and the totals. */
export const StockInvoiceDetailDialog: React.FC<{ id: string | null; onClose: () => void }> = ({ id, onClose }) => {
  const q = useQuery({ queryKey: inventoryKeys.invoice(id ?? ""), queryFn: () => stockInvoicesApi.detail(id!), enabled: !!id });
  if (!id) return null;
  const d = q.data;
  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title={d ? `${INVOICE_KIND_LABEL[d.kind]} ${d.number}` : "Invoice"} size="lg" hideFooter>
      {!d ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <div className="space-y-5">
          <section className="grid gap-x-8 sm:grid-cols-2">
            <div>
              <Row label="Status">{INVOICE_STATUS_LABEL[d.status]}</Row>
              <Row label="Date">{d.invoiceDate}</Row>
              <Row label="Branch">{d.branchName}</Row>
            </div>
            <div>
              {d.supplierName && <Row label="Supplier">{d.supplierName}</Row>}
              {d.supplierRef && <Row label="Supplier invoice no.">{d.supplierRef}</Row>}
              <Row label="Entered by">{d.createdBy ?? ""}</Row>
              {d.voidedAt && <Row label="Voided">{d.voidReason ?? d.voidedAt.slice(0, 10)}</Row>}
            </div>
          </section>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-ink-3">
                  <th className="py-1.5">Product</th>
                  <th className="text-right">Qty</th>
                  <th className="text-right">Cost each</th>
                  <th className="text-right">Discount</th>
                  <th className="text-right">Tax</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {d.lines.map((l) => (
                  <tr key={l.id} className="border-t border-line">
                    <td className="py-1.5">
                      {l.productName}
                      {l.sku && <span className="block text-xs text-ink-3">{l.sku}</span>}
                    </td>
                    <td className="text-right">{quantityText(l.quantity)} {l.unit ?? ""}</td>
                    <td className="text-right">{l.unitPrice}</td>
                    <td className="text-right">{l.discount}</td>
                    <td className="text-right">{l.taxAmount}</td>
                    <td className="text-right">{l.lineTotal}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="ml-auto max-w-xs">
            <Row label="Subtotal">{d.subtotal}</Row>
            <Row label="Discount">{d.discountAmount}</Row>
            <Row label="Tax">{d.taxAmount}</Row>
            <Row label="Total"><strong>{d.total}</strong></Row>
          </div>
          {d.notes && <p className="text-sm text-ink-2">{d.notes}</p>}
        </div>
      )}
    </FormDialog>
  );
};
