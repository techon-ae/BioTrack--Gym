import React from "react";
import { EmptyState } from "@biometric/ui";
import { PackageCheck } from "lucide-react";
import type { GymDashboard } from "@biometric/shared";
import { tr } from "@/i18n";

/** Products at or under their reorder level, the lowest first. */
export const LowStockCard: React.FC<{ data: NonNullable<GymDashboard["stock"]>; onOpen?: () => void }> = ({ data, onOpen }) => (
  <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-card">
    <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
      <h3 className="text-sm font-semibold text-ink">{tr("Low stock")}</h3>
      {onOpen && data.lowCount > 0 && (
        <button type="button" onClick={onOpen} className="text-xs text-blue-600 hover:underline">
          {tr("Open products")}
        </button>
      )}
    </div>
    {data.items.length === 0 ? (
      <EmptyState icon={PackageCheck} title={tr("Stock looks fine")} description={tr("No product is at or under its reorder level.")} className="py-10" />
    ) : (
      <ul className="divide-y divide-slate-100">
        {data.items.map((p) => (
          <li key={p.productId} className="flex items-center gap-3 px-5 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{p.name}</p>
              <p className="truncate text-xs text-ink-3">{p.sku}</p>
            </div>
            <p className="shrink-0 text-xs tabular-nums text-ink-2">
              <span className={Number(p.onHand) <= 0 ? "font-semibold text-bad" : "font-semibold text-ink"}>{Number(p.onHand)}</span>
              {` / ${Number(p.reorderLevel)}`}
            </p>
          </li>
        ))}
      </ul>
    )}
  </div>
);
