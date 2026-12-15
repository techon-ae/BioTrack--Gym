import React from "react";
import { Minus, Plus, Trash2, X } from "lucide-react";
import { Button, FormField, Input, Select, Switch } from "@biometric/ui";
import { fromCents } from "@biometric/shared";
import { tr } from "@/i18n";
import { newPaymentRow, type PosCart } from "../hooks/usePosCart";
import type { DiscountItem, PaymentMethodItem } from "@/features/gym-setup/services/gym-setup.service";

interface Props {
  cart: PosCart;
  currency: string;
  hasMember: boolean;
  discounts: DiscountItem[];
  methods: PaymentMethodItem[];
  error: string | null;
  isSaving: boolean;
  canPrint: boolean;
  onComplete: () => void;
  onPrint: () => void;
}

const bump = (value: string, by: number) => String(Math.max(Math.round((Number(value || 0) + by) * 1000) / 1000, 0));

/** The order: lines with quantity and price, discount, tax exempt, notes, payment, and Complete. */
export const PosCartPanel: React.FC<Props> = ({ cart, currency, hasMember, discounts, methods, error, isSaving, canPrint, onComplete, onPrint }) => {
  const a = cart.amounts;
  const total = a?.totalCents ?? 0;
  const remaining = total - cart.paidCents;
  const fmt = (cents: number) => fromCents(cents);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {cart.lines.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-ink-3">{tr("Cart is empty")}</p>
        ) : (
          <ul className="divide-y divide-line">
            {cart.lines.map((l, i) => (
              <li key={l.product.id} className="space-y-1.5 px-4 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 text-sm font-medium text-ink">{l.product.name}</span>
                  <span className="shrink-0 text-sm font-semibold text-ink">{a ? fmt(a.lines[i]?.totalCents ?? 0) : ""}</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center rounded-lg border border-line">
                    <button type="button" aria-label={tr("Less")} className="p-1.5 text-ink-2 hover:text-ink" onClick={() => (Number(l.quantity) <= 1 ? cart.remove(l.product.id) : cart.change(l.product.id, { quantity: bump(l.quantity, -1) }))}>
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input aria-label={tr("Quantity")} inputMode="decimal" value={l.quantity} onChange={(e) => cart.change(l.product.id, { quantity: e.target.value })} className="w-12 bg-transparent text-center text-sm outline-none" />
                    <button type="button" aria-label={tr("More")} className="p-1.5 text-ink-2 hover:text-ink" onClick={() => cart.change(l.product.id, { quantity: bump(l.quantity, 1) })}>
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <input aria-label={tr("Price")} inputMode="decimal" value={l.unitPrice} onChange={(e) => cart.change(l.product.id, { unitPrice: e.target.value })} className="w-20 rounded-lg border border-line px-2 py-1.5 text-sm" />
                  <input aria-label={tr("Line discount")} inputMode="decimal" placeholder={tr("Disc.")} value={l.discount} onChange={(e) => cart.change(l.product.id, { discount: e.target.value })} className="w-16 rounded-lg border border-line px-2 py-1.5 text-sm" />
                  <span className="text-xs text-ink-3">{cart.taxExempt ? "0%" : `${Number(l.product.taxRate)}%`}</span>
                  <button type="button" aria-label={tr("Remove")} className="ms-auto p-1.5 text-ink-3 hover:text-bad" onClick={() => cart.remove(l.product.id)}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-3 border-t border-line p-4">
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between text-ink-2"><dt>{tr("Subtotal")}</dt><dd>{a ? fmt(a.subtotalCents) : "0.00"}</dd></div>
          <div className="flex justify-between text-ink-2"><dt>{tr("Discount")}</dt><dd className="text-bad">{a ? fmt(a.discountCents) : "0.00"}</dd></div>
          <div className="flex justify-between text-ink-2"><dt>{tr("Tax")}</dt><dd>{a ? fmt(a.taxCents) : "0.00"}</dd></div>
          <div className="flex justify-between text-lg font-bold text-ink"><dt>{tr("Total")}</dt><dd>{`${currency} ${fmt(total)}`}</dd></div>
        </dl>

        <div className="grid grid-cols-[1fr_5rem_5rem] gap-2">
          <Select
            aria-label={tr("Discount")}
            value={cart.discount.kind === "PRESET" ? cart.discount.presetId : cart.discount.kind}
            onChange={(e) => {
              const v = e.target.value;
              const preset = discounts.find((d) => d.id === v);
              if (preset) cart.setDiscount({ ...cart.discount, kind: "PRESET", presetId: preset.id, presetType: preset.type, presetValue: preset.value });
              else cart.setDiscount({ ...cart.discount, kind: v === "MANUAL" ? "MANUAL" : "NONE" });
            }}
          >
            <option value="NONE">{tr("No discount")}</option>
            {discounts.map((d) => (
              <option key={d.id} value={d.id}>{`${d.name} (${d.type === "PERCENT" ? `${Number(d.value)}%` : d.value})`}</option>
            ))}
            <option value="MANUAL">{tr("Manual discount")}</option>
          </Select>
          <Select aria-label={tr("Type")} disabled={cart.discount.kind !== "MANUAL"} value={cart.discount.type} onChange={(e) => cart.setDiscount({ ...cart.discount, type: e.target.value as "PERCENT" | "AMOUNT" })}>
            <option value="PERCENT">%</option>
            <option value="AMOUNT">{currency}</option>
          </Select>
          <Input aria-label={tr("Value")} inputMode="decimal" disabled={cart.discount.kind !== "MANUAL"} value={cart.discount.value} onChange={(e) => cart.setDiscount({ ...cart.discount, value: e.target.value })} />
        </div>

        <label className="flex items-center justify-between text-sm text-ink">
          {tr("Tax exempt")}
          <Switch checked={cart.taxExempt} onCheckedChange={cart.setTaxExempt} />
        </label>
        <Input aria-label={tr("Notes")} placeholder={tr("Optional order notes...")} value={cart.notes} onChange={(e) => cart.setNotes(e.target.value)} maxLength={1000} />

        {hasMember && (
          <label className="flex items-center justify-between text-sm text-ink">
            {tr("Charge to member account")}
            <Switch checked={cart.charge} onCheckedChange={cart.setCharge} />
          </label>
        )}
        {!cart.charge && (
          <div className="space-y-2">
            {cart.payments.map((p) => (
              <div key={p.key} className="grid grid-cols-[1fr_6rem_2rem] items-center gap-2">
                <Select aria-label={tr("Paid by")} value={p.methodId} onChange={(e) => cart.setPayments(cart.payments.map((x) => (x.key === p.key ? { ...x, methodId: e.target.value } : x)))}>
                  <option value="">{tr("Pick a method")}</option>
                  {methods.filter((m) => m.isActive).map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </Select>
                <Input aria-label={tr("Amount")} inputMode="decimal" value={p.amount} onChange={(e) => cart.setPayments(cart.payments.map((x) => (x.key === p.key ? { ...x, amount: e.target.value } : x)))} />
                <button type="button" aria-label={tr("Remove payment")} className="text-ink-3 hover:text-bad" onClick={() => cart.setPayments(cart.payments.filter((x) => x.key !== p.key))}>
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
            <div className="flex items-center justify-between">
              <Button type="button" variant="secondary" className="gap-1.5" onClick={() => cart.setPayments([...cart.payments, newPaymentRow(methods.find((m) => m.isActive)?.id ?? "", remaining > 0 ? fromCents(remaining) : "")])}>
                <Plus className="h-3.5 w-3.5" />
                {tr("Add payment")}
              </Button>
              <span className="text-sm text-ink-2">
                {tr("Remaining")} <strong className={remaining > 0 ? "text-bad" : "text-ok"}>{fmt(Math.max(remaining, 0))}</strong>
              </span>
            </div>
          </div>
        )}
        {cart.charge && <p className="text-xs text-ink-2">{tr("The whole amount is added to the member's account. Take payment later on the Invoices page.")}</p>}
        {(error || cart.problem) && <p className="text-sm text-bad">{tr(error ?? cart.problem ?? "")}</p>}

        <div className="flex gap-2">
          <Button type="button" variant="primary" className="h-11 flex-1 bg-ok text-base" disabled={isSaving || cart.lines.length === 0} onClick={onComplete}>
            {isSaving ? tr("Saving...") : tr("Complete")}
          </Button>
          <Button type="button" variant="secondary" className="h-11" disabled={!canPrint} onClick={onPrint}>
            {tr("Print")}
          </Button>
          <Button type="button" variant="ghost" className="h-11" aria-label={tr("Clear the cart")} disabled={cart.lines.length === 0} onClick={cart.clear}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
};
