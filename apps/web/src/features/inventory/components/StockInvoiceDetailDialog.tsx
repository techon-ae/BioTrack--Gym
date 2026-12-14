import React from "react";
import { useQuery } from "@tanstack/react-query";
import { FormDialog, Skeleton } from "@biometric/ui";
import { INVOICE_KIND_LABEL, INVOICE_STATUS_LABEL, quantityText } from "@biometric/shared";
import { inventoryKeys } from "../hooks/useInventory";
import { stockInvoicesApi } from "../services/inventory.service";
import { tr } from "@/i18n";

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex justify-between gap-4 py-1.5 text-sm border-b border-line last:border-0">
    <span className="text-ink-3">{label}</span>
    <span className="text-ink text-end">{children}</span>
  </div>
);

/** One invoice: the head, the lines and the totals. */
export const StockInvoiceDetailDialog: React.FC<{ id: string | null; onClose: () => void }> = ({ id, onClose }) => {
  const q = useQuery({ queryKey: inventoryKeys.invoice(id ?? ""), queryFn: () => stockInvoicesApi.detail(id!), enabled: !!id });
  if (!id) return null;
  const d = q.data;
  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title={d ? `${tr(INVOICE_KIND_LABEL[d.kind])} ${d.number}` : tr("Invoice")} size="lg" hideFooter>
      {!d ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <div className="space-y-5">
          <section className="grid gap-x-8 sm:grid-cols-2">
            <div>
              <Row label={tr("Status")}>{tr(INVOICE_STATUS_LABEL[d.status])}</Row>
              <Row label={tr("Date")}>{d.invoiceDate}</Row>
              <Row label={tr("Branch")}>{d.branchName}</Row>
            </div>
            <div>
              {d.supplierName && <Row label={tr("Supplier")}>{d.supplierName}</Row>}
              {d.supplierRef && <Row label={tr("Supplier invoice no.")}>{d.supplierRef}</Row>}
              <Row label={tr("Entered by")}>{d.createdBy ?? ""}</Row>
              {d.voidedAt && <Row label={tr("Voided")}>{d.voidReason ?? d.voidedAt.slice(0, 10)}</Row>}
            </div>
          </section>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-start text-xs uppercase text-ink-3">
                  <th className="py-1.5">{tr("Product")}</th>
                  <th className="text-end">{tr("Qty")}</th>
                  <th className="text-end">{tr("Cost each")}</th>
                  <th className="text-end">{tr("Discount")}</th>
                  <th className="text-end">{tr("Tax")}</th>
                  <th className="text-end">{tr("Total")}</th>
                </tr>
              </thead>
              <tbody>
                {d.lines.map((l) => (
                  <tr key={l.id} className="border-t border-line">
                    <td className="py-1.5">
                      {l.productName}
                      {l.sku && <span className="block text-xs text-ink-3">{l.sku}</span>}
                    </td>
                    <td className="text-end">{quantityText(l.quantity)} {l.unit ?? ""}</td>
                    <td className="text-end">{l.unitPrice}</td>
                    <td className="text-end">{l.discount}</td>
                    <td className="text-end">{l.taxAmount}</td>
                    <td className="text-end">{l.lineTotal}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="ms-auto max-w-xs">
            <Row label={tr("Subtotal")}>{d.subtotal}</Row>
            <Row label={tr("Discount")}>{d.discountAmount}</Row>
            <Row label={tr("Tax")}>{d.taxAmount}</Row>
            <Row label={tr("Total")}><strong>{d.total}</strong></Row>
          </div>
          {d.notes && <p className="text-sm text-ink-2">{d.notes}</p>}
        </div>
      )}
    </FormDialog>
  );
};
