import React from "react";
import { AlertTriangle, Banknote, CalendarClock, CircleDollarSign, PackageCheck, Receipt, ShoppingCart, Truck, UserCheck, Users, Wallet } from "lucide-react";
import { Card, Skeleton } from "@biometric/ui";
import { DASHBOARD_PERIOD_LABEL } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { useGymDashboard } from "../hooks/useGymDashboard";
import { DashboardPeriodBar } from "./DashboardPeriodBar";
import { CheckInsCard } from "./CheckInsCard";
import { ExpiringMembersCard } from "./ExpiringMembersCard";
import { KpiTile } from "./DashboardCharts";
import { LowStockCard } from "./LowStockCard";
import { SalesTrendChart } from "./SalesTrendChart";
import { tr } from "@/i18n";

interface Props {
  branchId: string | null;
  can: CanFn;
  onNavigate: (tab: string) => void;
}

/** An amount with its currency and thousands separators. */
const amount = (currency: string, value: string) =>
  `${currency} ${Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const GRID_SALES = "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4";
const GRID_PEOPLE = "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3";

/** The gym's dashboard: sales for the chosen dates, what is owed, memberships ending, check-ins and stock. */
export const GymDashboardView: React.FC<Props> = ({ branchId, can, onNavigate }) => {
  const d = useGymDashboard(branchId);
  const data = d.data;
  const open = (allowed: boolean, tab: string) => (allowed ? () => onNavigate(tab) : undefined);
  const canMemberships = can("memberships", "read");
  const canInvoices = can("invoices", "read") || can("pos", "read");
  const periodLabel = tr(DASHBOARD_PERIOD_LABEL[d.period]).toLowerCase();
  const currency = data?.currency ?? "";
  const show = (value: string | null | undefined) => (value == null ? null : amount(currency, value));

  return (
    <div className="space-y-5">
      <DashboardPeriodBar
        period={d.period}
        onPeriod={d.setPeriod}
        from={d.from}
        to={d.to}
        onFrom={d.setFrom}
        onTo={d.setTo}
        problem={d.problem}
        onRefresh={() => void d.refetch()}
        refreshing={d.isFetching}
      />

      {d.isError && !data && <p className="text-sm text-bad">{tr("The dashboard could not be loaded. It will try again shortly.")}</p>}
      {!data && !d.isError && !d.problem && (
        <div className={GRID_SALES}>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-24 rounded-3xl" />
          ))}
        </div>
      )}

      {data && (
        <>
          {data.sales && (
            <div className={GRID_SALES}>
              {data.sales.subscriptions !== null || data.sales.pos !== null ? (
                <KpiTile
                  label={tr("Sales")}
                  value={show(data.sales.total)}
                  hint={`${tr("Memberships and shop")}, ${periodLabel}`}
                  icon={CircleDollarSign}
                  tone="bg-primary-soft"
                  iconTone="text-primary"
                />
              ) : null}
              {show(data.sales.pos) && (
                <KpiTile label={tr("POS sales")} value={show(data.sales.pos)} hint={periodLabel} icon={ShoppingCart} tone="bg-primary-soft" iconTone="text-primary" onClick={open(canInvoices, "invoices")} />
              )}
              {show(data.sales.subscriptions) && (
                <KpiTile label={tr("Subscription sales")} value={show(data.sales.subscriptions)} hint={periodLabel} icon={Receipt} tone="bg-primary-soft" iconTone="text-primary" onClick={open(canMemberships, "memberships")} />
              )}
              {show(data.sales.purchases) && (
                <KpiTile label={tr("Purchases")} value={show(data.sales.purchases)} hint={periodLabel} icon={Truck} tone="bg-primary-soft" iconTone="text-primary" onClick={open(can("stock_invoices", "read"), "stock-invoices")} />
              )}
            </div>
          )}

          <div className={GRID_PEOPLE}>
            {data.balances && show(data.balances.receivables) && (
              <KpiTile label={tr("Member receivables")} value={show(data.balances.receivables)} hint={tr("Owed by members now")} icon={Wallet} tone="bg-rose-50" iconTone="text-rose-600" onClick={open(canMemberships, "memberships")} />
            )}
            {data.balances && show(data.balances.payables) && (
              <KpiTile label={tr("Supplier payables")} value={show(data.balances.payables)} hint={tr("Owed to suppliers now")} icon={Banknote} tone="bg-orange-50" iconTone="text-orange-600" onClick={open(can("stock_invoices", "read"), "stock-invoices")} />
            )}
            {data.members?.expiringSoon != null && (
              <KpiTile label={tr("Expiring in {n} days", { n: d.expiryDays })} value={data.members.expiringSoon} hint={tr("Memberships ending soon")} icon={CalendarClock} tone="bg-amber-50" iconTone="text-amber-600" onClick={open(canMemberships, "memberships")} />
            )}
            {data.members?.active != null && (
              <KpiTile label={tr("Active members")} value={data.members.active} hint={tr("With a running membership")} icon={Users} tone="bg-primary-soft" iconTone="text-primary" onClick={open(canMemberships, "memberships")} />
            )}
            {data.members?.checkInsToday != null && (
              <KpiTile label={tr("Check-ins today")} value={data.members.checkInsToday} hint={tr("Different members")} icon={UserCheck} tone="bg-primary-soft" iconTone="text-primary" onClick={open(can("punches", "read"), "punches")} />
            )}
            {data.stock && (
              <KpiTile
                label={tr("Low stock")}
                value={data.stock.lowCount}
                hint={data.stock.lowCount === 0 ? tr("Nothing to reorder") : tr("Products to reorder")}
                icon={data.stock.lowCount > 0 ? AlertTriangle : PackageCheck}
                tone={data.stock.lowCount > 0 ? "bg-rose-50" : "bg-emerald-50"}
                iconTone={data.stock.lowCount > 0 ? "text-rose-600" : "text-emerald-600"}
                onClick={open(can("products", "read"), "products")}
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {data.trend && (
              <Card className="rounded-3xl border border-white bg-white p-5 shadow-card">
                <h3 className="text-sm font-semibold text-ink">{tr("Sales, last 7 days")}</h3>
                <SalesTrendChart points={data.trend} currency={currency} />
              </Card>
            )}
            {data.expiring && <ExpiringMembersCard data={data.expiring} days={d.expiryDays} onDays={d.setExpiryDays} onViewAll={open(canMemberships, "memberships")} />}
            {data.checkIns && <CheckInsCard data={data.checkIns} onOpen={open(can("punches", "read"), "punches")} />}
            {data.stock && <LowStockCard data={data.stock} onOpen={open(can("products", "read"), "products")} />}
          </div>
        </>
      )}
    </div>
  );
};
