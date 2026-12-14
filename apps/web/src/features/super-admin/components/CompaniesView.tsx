import React, { useMemo, useState } from "react";
import { AlertTriangle, Building2, CheckCircle2, Clock, Cpu, KeyRound, Pencil, ShieldCheck, Users, XCircle } from "lucide-react";
import { DataTable, FilterBar, RowMenu, SearchField, StatCard, StatusBadge, formatDate, type ColumnDef } from "@biometric/ui";
import { VALIDITY_STATUS_LABEL, validityStatus, type ValidityStatus } from "@biometric/shared";
import { localToday } from "@/lib/local-date";
import { money } from "../lib/money";
import type { CompanyItem } from "../services/super-admin.service";
import { tr } from "@/i18n";

const plural = (n: number, word: string) => tr(n === 1 ? word : `${word}s`);

/** The shared badge colours these by name. */
const VALIDITY_TONE: Record<Exclude<ValidityStatus, "NO_END">, string> = { ACTIVE: "ACTIVE", EXPIRING: "PENDING", EXPIRED: "TERMINATED" };

interface CompaniesViewProps {
  companies: CompanyItem[];
  isLoading: boolean;
  onEdit: (company: CompanyItem) => void;
  onSuspend: (company: CompanyItem) => void;
  onReactivate: (company: CompanyItem) => void;
  onResetPassword: (company: CompanyItem) => void;
}

/** The company list: totals on top, then every company with what it uses and until when. */
export const CompaniesView: React.FC<CompaniesViewProps> = ({ companies, isLoading, onEdit, onSuspend, onReactivate, onResetPassword }) => {
  const [search, setSearch] = useState("");
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => !q || [c.name, ...c.adminEmails].some((text) => text.toLowerCase().includes(q)));
  }, [companies, search]);

  const count = (status: string) => companies.filter((c) => c.status === status).length;
  const members = companies.reduce((sum, c) => sum + (c.usage?.members || 0), 0);

  const columns = useMemo<ColumnDef<CompanyItem>[]>(
    () => [
      {
        accessorKey: "name",
        header: tr("Company"),
        cell: ({ row }) => {
          const [email, ...others] = row.original.adminEmails;
          return (
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                <Building2 className="h-4 w-4" />
              </span>
              <div>
                <span className="block text-sm font-semibold text-ink">{row.original.name}</span>
                <span className="block text-xs text-ink-3" title={row.original.adminEmails.join(", ")}>
                  {email ?? tr("No admin email")}
                  {others.length > 0 && tr(" +{length} more", { length: others.length })}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: tr("Status"),
        cell: ({ row }) => (
          <div>
            <StatusBadge status={row.original.status} />
            {row.original.status === "SUSPENDED" && row.original.suspendedForExpiry && (
              <span className="mt-1 block text-[11px] text-ink-3">{tr("End date passed")}</span>
            )}
          </div>
        ),
      },
      {
        id: "validUntil",
        header: tr("Valid until"),
        accessorFn: (c) => c.validUntil ?? "",
        cell: ({ row }) => {
          const { validUntil, price, currency } = row.original;
          const status = validityStatus(validUntil, localToday());
          return (
            <div>
              {validUntil && status !== "NO_END" ? (
                <span className="flex items-center gap-2">
                  <span className="whitespace-nowrap text-sm text-ink">{formatDate(validUntil)}</span>
                  <StatusBadge status={VALIDITY_TONE[status]} label={tr(VALIDITY_STATUS_LABEL[status])} />
                </span>
              ) : (
                <span className="text-xs text-ink-3">{tr(VALIDITY_STATUS_LABEL.NO_END)}</span>
              )}
              {price !== null && <span className="block text-[11px] text-ink-3">{money(price, currency)}</span>}
            </div>
          );
        },
      },
      {
        accessorKey: "timezone",
        header: tr("Time zone"),
        cell: ({ row }) => (
          <span className="flex items-center gap-1.5 text-xs text-ink-2">
            <Clock className="h-3.5 w-3.5 text-ink-3" />
            {row.original.timezone}
          </span>
        ),
      },
      {
        id: "usage",
        header: tr("In use"),
        cell: ({ row }) => {
          const c = row.original;
          const of = (max?: number | null) => (max ? ` ${tr("of {max}", { max })}` : "");
          return (
            <div className="space-y-1">
              <span className="flex items-center gap-1.5 text-xs font-medium text-ink">
                <Users className="h-3.5 w-3.5 text-primary" />
                {tr("{v}{v2} active members", { v: c.usage?.members || 0, v2: of(c.maxMembers) })}
              </span>
              <span className="flex items-center gap-1.5 text-[11px] text-ink-2">
                <Cpu className="h-3 w-3 text-ink-3" />
                {c.usage?.devices || 0}
                {of(c.maxDevices)} {plural(c.maxDevices || c.usage?.devices || 0, "device")}, {c.usage?.branches || 0}
                {of(c.maxBranches)} {(c.maxBranches || c.usage?.branches || 0) === 1 ? tr("branch") : tr("branches")}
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
                label={tr("Actions for {name}", { name: c.name })}
                items={[
                  { label: tr("Edit company"), icon: Pencil, onSelect: () => onEdit(c) },
                  ...(c.admins.length ? [{ label: tr("Reset admin password"), icon: KeyRound, onSelect: () => onResetPassword(c) }] : []),
                  c.status === "ACTIVE"
                    ? { label: tr("Suspend company"), icon: XCircle, tone: "danger", separated: true, onSelect: () => onSuspend(c) }
                    : { label: tr("Reactivate company"), icon: CheckCircle2, separated: true, onSelect: () => onReactivate(c) },
                ]}
              />
            </div>
          );
        },
      },
    ],
    [onEdit, onSuspend, onReactivate, onResetPassword]
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={tr("Companies")} value={companies.length} hint={tr("All client companies")} icon={Building2} />
        <StatCard label={tr("Active")} value={count("ACTIVE")} hint={tr("Can sign in")} icon={ShieldCheck} />
        <StatCard label={tr("Suspended")} value={count("SUSPENDED")} hint={tr("Cannot sign in")} icon={AlertTriangle} />
        <StatCard label={tr("Active members")} value={members} hint={tr("Across all companies")} icon={Users} />
      </div>
      <FilterBar right={<SearchField value={search} onValueChange={setSearch} placeholder={tr("Search name or email")} />}>
        <span className="text-sm text-ink-2">
          {visible.length} {visible.length === 1 ? tr("company") : tr("companies")}
        </span>
      </FilterBar>
      <DataTable
        columns={columns}
        data={visible}
        pageSize={8}
        noun="companies"
        isLoading={isLoading && companies.length === 0}
        emptyMessage={companies.length ? tr("No company matches the search.") : tr("No companies yet. Use Add company to create the first one.")}
      />
    </div>
  );
};
