import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge, Card, EmptyState, Skeleton, Building2 } from "@biometric/ui";
import { organizationApi } from "../../organization/services/organization.service";

/** Time zone as the current UTC offset, e.g. "Asia/Dubai (UTC+4)". */
function describeZone(timeZone: string): string {
  try {
    const part = new Intl.DateTimeFormat("en", { timeZone, timeZoneName: "shortOffset" })
      .formatToParts(new Date())
      .find((p) => p.type === "timeZoneName")?.value;
    return part ? `${timeZone} (${part.replace("GMT", "UTC")})` : timeZone;
  } catch {
    return timeZone;
  }
}

/** The company's branches, time zones and head count, straight from the database. */
export const WorkspaceProfile: React.FC = () => {
  const branches = useQuery({ queryKey: ["organization", "branches"], queryFn: organizationApi.getBranches });

  if (branches.isLoading) return <Skeleton className="h-64 w-full rounded-2xl" />;
  if (branches.error) {
    return <EmptyState icon={Building2} title="Could not load your branches" description={branches.error.message} />;
  }

  const list = branches.data ?? [];
  const people = list.reduce((sum, b) => sum + (b.employeeCount ?? 0), 0);
  const active = list.filter((b) => b.isActive).length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Branches", value: list.length, note: `${active} active` },
          { label: "People", value: people, note: "across all branches you can see" },
          { label: "Time zones", value: new Set(list.map((b) => b.timezone)).size, note: "in use" },
        ].map((s) => (
          <Card key={s.label} className="border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">{s.label}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">{s.value}</p>
            <p className="mt-0.5 text-xs text-slate-400">{s.note}</p>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden border border-slate-200 bg-white p-0">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Your branches</h2>
          <p className="text-xs text-slate-500">Each branch keeps its own time zone, so punch times are read correctly.</p>
        </div>
        {list.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">No branches yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3.5">
                <span className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <Building2 className="h-4 w-4" />
                  </span>
                  <span className="truncate text-sm font-medium text-slate-900">{b.name}</span>
                </span>
                <span className="text-sm text-slate-500">{describeZone(b.timezone)}</span>
                <span className="w-24 text-sm tabular-nums text-slate-600">
                  {b.employeeCount ?? 0} {b.employeeCount === 1 ? "person" : "people"}
                </span>
                <Badge variant={b.isActive ? "success" : "neutral"}>{b.isActive ? "Active" : "Inactive"}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};
