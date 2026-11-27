import React, { useMemo, useState } from "react";
import { AlertTriangle, Building2, CheckCircle2, Clock, Cpu, CreditCard, ShieldCheck, Users, XCircle } from "lucide-react";
import { DataTable, FilterBar, RowMenu, SearchField, StatCard, StatusBadge, formatDate, type ColumnDef } from "@biometric/ui";
import { currentSubscription } from "@biometric/shared";
import { localToday } from "@/lib/local-date";
import { SubscriptionBadge } from "./subscriptions/SubscriptionBadge";
import type { CompanyItem, Subscription } from "../services/super-admin.service";

const plural = (n: number, word: string) => (n === 1 ? word : `${word}s`);

interface CompaniesViewProps {
  companies: CompanyItem[];
  isLoading: boolean;
  onSuspend: (company: CompanyItem) => void;
  onReactivate: (company: CompanyItem) => void;
  /** Every subscription, to show each company's current one. */
  subscriptions: Subscription[];
  onSubscribe: (company: CompanyItem) => void;
}

/** The company list: totals on top, then every company with what it uses. */
export const CompaniesView: React.FC<CompaniesViewProps> = ({
  companies,
  isLoading,
  onSuspend,
  onReactivate,
  subscriptions,
  onSubscribe,
}) => {
  const [search, setSearch] = useState("");
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => !q || c.name.toLowerCase().includes(q));
  }, [companies, search]);

  const count = (status: string) => companies.filter((c) => c.status === status).length;
  const employees = companies.reduce((sum, c) => sum + (c.usage?.employees || 0), 0);

  const columns = useMemo<ColumnDef<CompanyItem>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Company",
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
              <Building2 className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold text-ink">{row.original.name}</span>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <div>
            <StatusBadge status={row.original.status} />
            {row.original.status === "SUSPENDED" && row.original.suspendedForSubscription && (
              <span className="mt-1 block text-[11px] text-ink-3">Subscription ended</span>
            )}
          </div>
        ),
      },
      {
        accessorKey: "timezone",
        header: "Time zone",
        cell: ({ row }) => (
          <span className="flex items-center gap-1.5 text-xs text-ink-2">
            <Clock className="h-3.5 w-3.5 text-ink-3" />
            {row.original.timezone}
          </span>
        ),
      },
      {
        id: "subscription",
        header: "Subscription",
        cell: ({ row }) => {
          const current = currentSubscription(
            subscriptions.filter((s) => s.companyId === row.original.id),
            localToday()
          );
          if (!current) return <span className="text-xs text-ink-3">None</span>;
          return (
            <div>
              <span className="mr-2 text-sm font-medium text-ink">{current.planName}</span>
              <SubscriptionBadge subscription={current} />
              <span className="block text-[11px] text-ink-3">until {formatDate(current.endsOn)}</span>
            </div>
          );
        },
      },
      {
        id: "usage",
        header: "In use",
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="space-y-1">
              <span className="flex items-center gap-1.5 text-xs font-medium text-ink">
                <Users className="h-3.5 w-3.5 text-primary" />
                {c.usage?.employees || 0}
                {c.maxEmployees ? ` of ${c.maxEmployees}` : ""} active employees
              </span>
              <span className="flex items-center gap-1.5 text-[11px] text-ink-2">
                <Cpu className="h-3 w-3 text-ink-3" />
                {c.usage?.devices || 0}
                {c.maxDevices ? ` of ${c.maxDevices}` : ""} {plural(c.usage?.devices || 0, "device")}, {c.usage?.branches || 0}{" "}
                {(c.usage?.branches || 0) === 1 ? "branch" : "branches"}
              </span>
            </div>
          );
        },
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="flex justify-end">
              <RowMenu
                label={`Actions for ${c.name}`}
                items={[
                  { label: "New subscription", icon: CreditCard, onSelect: () => onSubscribe(c) },
                  c.status === "ACTIVE"
                    ? { label: "Suspend company", icon: XCircle, tone: "danger", separated: true, onSelect: () => onSuspend(c) }
                    : { label: "Reactivate company", icon: CheckCircle2, separated: true, onSelect: () => onReactivate(c) },
                ]}
              />
            </div>
          );
        },
      },
    ],
    [onSuspend, onReactivate, onSubscribe, subscriptions]
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Companies" value={companies.length} hint="All client companies" icon={Building2} />
        <StatCard label="Active" value={count("ACTIVE")} hint="Can sign in" icon={ShieldCheck} />
        <StatCard label="Suspended" value={count("SUSPENDED")} hint="Cannot sign in" icon={AlertTriangle} />
        <StatCard label="Active employees" value={employees} hint="Across all companies" icon={Users} />
      </div>
      <FilterBar right={<SearchField value={search} onValueChange={setSearch} placeholder="Search company name..." />}>
        <span className="text-sm text-ink-2">
          {visible.length} {visible.length === 1 ? "company" : "companies"}
        </span>
      </FilterBar>
      <DataTable
        columns={columns}
        data={visible}
        pageSize={8}
        noun="companies"
        isLoading={isLoading && companies.length === 0}
        emptyMessage={companies.length ? "No company matches the search." : "No companies yet. Use Add company to create the first one."}
      />
    </div>
  );
};
