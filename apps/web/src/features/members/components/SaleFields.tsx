import React from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@biometric/ui";
import { useSetupList } from "@/features/gym-setup/hooks/useSetupList";
import type { DraftSale } from "@/features/memberships/components/MembershipDialog";
import { tr } from "@/i18n";

/** A first membership chosen while the member is being registered. No sale means none. */
export type FirstSale = DraftSale | null;

export const EMPTY_SALE: FirstSale = null;

interface SaleFieldsProps {
  sale: FirstSale;
  /** Opens the sell form (the same one used from Edit member). */
  onSell: () => void;
  onRemove: () => void;
}

/** The Subscription tab of the register form: the same heading and sell form as when editing a member. */
export const SaleFields: React.FC<SaleFieldsProps> = ({ sale, onSell, onRemove }) => {
  const plans = useSetupList("plans", true);
  const plan = sale ? plans.items.find((p) => p.id === sale.planId) : undefined;

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-2">{tr("Memberships")}</h3>
        {!sale && (
          <Button type="button" variant="secondary" size="sm" className="gap-1.5" onClick={onSell}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {tr("Add membership")}
          </Button>
        )}
      </div>
      {!sale ? (
        <p className="text-sm text-ink-3">{tr("No membership yet.")}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
          <span className="font-medium text-ink">{plan?.name ?? tr("Plan")}</span>
          <span className="text-ink-2">{`${tr("Starts")} ${sale.startDate}`}</span>
          {sale.payment && <span className="text-ink-2">{tr("Paid {amount}", { amount: sale.payment.amount })}</span>}
          <span className="ms-auto flex items-center gap-1">
            <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={onSell}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              {tr("Edit")}
            </Button>
            <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={onRemove}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {tr("Remove")}
            </Button>
          </span>
        </div>
      )}
    </section>
  );
};
