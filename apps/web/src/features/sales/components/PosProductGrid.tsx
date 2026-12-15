import React from "react";
import { Package, Search } from "lucide-react";
import { Skeleton } from "@biometric/ui";
import { quantityText } from "@biometric/shared";
import { productsApi, type ProductItem } from "@/features/inventory/services/inventory.service";
import { cn } from "@biometric/ui";
import { tr } from "@/i18n";

interface Props {
  products: ProductItem[];
  isLoading: boolean;
  currency: string;
  onPick: (product: ProductItem) => void;
}

/** The product cards: picture, price, name and what is in stock. A counted product with none left cannot be picked. */
export const PosProductGrid: React.FC<Props> = ({ products, isLoading, currency, onPick }) => {
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-40 w-full" />
        ))}
      </div>
    );
  }
  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-16 text-center text-ink-2">
        <Search className="h-6 w-6" aria-hidden="true" />
        <p className="text-sm">{tr("No products match. Try another word or category.")}</p>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {products.map((p) => {
        const out = p.trackStock && Number(p.onHand) <= 0;
        return (
          <button
            key={p.id}
            type="button"
            disabled={out}
            onClick={() => onPick(p)}
            className={cn(
              "flex flex-col overflow-hidden rounded-xl border border-line bg-surface text-start shadow-card transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              out ? "cursor-not-allowed opacity-50" : "hover:-translate-y-0.5 hover:border-primary"
            )}
          >
            <span className="flex h-24 items-center justify-center bg-panel">
              {p.imageVersion ? (
                <img src={productsApi.imageUrl(p.id, p.imageVersion)} alt="" className="h-full w-full object-cover" loading="lazy" />
              ) : (
                <Package className="h-7 w-7 text-ink-3" aria-hidden="true" />
              )}
            </span>
            <span className="flex-1 space-y-0.5 p-2.5">
              <span className="block text-base font-semibold text-ink">{`${currency} ${p.salePrice}`}</span>
              <span className="block truncate text-[13px] text-ink">{p.name}</span>
              <span className={cn("block text-xs", out ? "text-bad" : "text-ink-3")}>
                {p.trackStock ? (out ? tr("Out of stock") : tr("{n} in stock", { n: quantityText(p.onHand) })) : p.categoryName ?? ""}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
};
