import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Button, EmptyState, Layers, Plus, Skeleton, cn } from "@biometric/ui";
import type { RuleSetSummary } from "@biometric/shared";
import { useGroupOverlaps, useRuleSet, useRuleSetList } from "../hooks/useRuleSets";
import { RuleSetEditor, type RuleAccess } from "./RuleSetEditor";
import { RuleSetFormDialog } from "./RuleSetFormDialog";
import type { AddableScope } from "../services/rules.service";
import type { BranchFocus } from "./RulesView";

interface ScopedRuleSetsTabProps {
  scope: AddableScope;
  access: RuleAccess;
  globalId: string | undefined;
  branch: BranchFocus;
}

/** Who a rule set covers. With all branches shown, departments carry their branch name. */
const coversText = (rs: RuleSetSummary, branch: BranchFocus) =>
  rs.scope === "GROUP"
    ? (rs.employeeGroupName ?? "Group removed")
    : rs.scope === "EMPLOYEE"
      ? rs.employees.map((p) => p.name).join(", ") || "Nobody"
      : rs.departments
        .map((d) => (branch || !d.branchName ? d.name : `${d.name} (${d.branchName})`))
        .join(", ") || "No departments";

const NOUN: Record<AddableScope, string> = { DEPARTMENT: "department", GROUP: "group", EMPLOYEE: "personal" };

/** Department, group or personal rule sets: a list on the left, the chosen one's editor on the right. */
export const ScopedRuleSetsTab: React.FC<ScopedRuleSetsTabProps> = ({ scope, access, globalId, branch }) => {
  const ruleSets = useRuleSetList(scope);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const selected = useRuleSet(selectedId);
  const globalDetail = useRuleSet(adding ? (globalId ?? null) : null);
  const overlaps = useGroupOverlaps(scope === "GROUP");

  // With a branch picked, the Department tab lists only rule sets covering at least one of its
  // departments, and the Personal tab only sets with someone from it. Groups can mix people
  // from any branch, so every group rule set stays listed.
  const items = useMemo(() => {
    const all = ruleSets.data ?? [];
    if (!branch || scope === "GROUP") return all;
    if (scope === "EMPLOYEE") return all.filter((rs) => rs.employees.some((p) => p.branchName === branch.name));
    return all.filter((rs) => rs.departments.some((d) => d.branchId === branch.id));
  }, [ruleSets.data, branch, scope]);
  const overlapItems = useMemo(() => {
    const all = overlaps.data?.items ?? [];
    return branch ? all.filter((o) => o.branchId === branch.id) : all;
  }, [overlaps.data, branch]);
  const overlapCount = branch ? overlapItems.length : (overlaps.data?.total ?? 0);
  // Keep a rule set open: the first one, or the next one if the open one disappears.
  useEffect(() => {
    if (items.length && !items.some((r) => r.id === selectedId)) setSelectedId(items[0].id);
  }, [items, selectedId]);

  const noun = NOUN[scope];
  const addButton = access.canCreate && (
    <Button size="sm" onClick={() => setAdding(true)} disabled={!globalId}>
      <Plus className="h-3.5 w-3.5" />
      Add {noun} rule set
    </Button>
  );

  if (ruleSets.isLoading) return <Skeleton className="h-64 w-full rounded-2xl" />;

  return (
    <div className="space-y-5">
      {scope === "GROUP" && (
        <p className="text-[13px] text-slate-500">
          A group can include people from any branch, so all group rule sets are listed.
        </p>
      )}

      {scope === "GROUP" && overlapCount > 0 && (
        <div role="status" className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">
              {overlapCount} {overlapCount === 1 ? "person is" : "people are"} in two or more groups with rule
              sets{branch ? ` in ${branch.name}` : ""}.
            </p>
            <p className="mt-0.5 text-amber-800">
              Only the oldest rule set applies to them. For example:{" "}
              {overlapItems
                .slice(0, 3)
                .map((o) => `${o.employeeName} follows ${o.ruleSets[0].name}`)
                .join("; ")}
              .
            </p>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState
          icon={Layers}
          title={branch && scope !== "GROUP" ? `No ${noun} rule sets in ${branch.name}` : `No ${noun} rule sets`}
          description={
            scope === "DEPARTMENT"
              ? `Everyone${branch ? ` in ${branch.name}` : ""} follows the Global rules. Add a department rule set when some departments work differently.`
              : scope === "EMPLOYEE"
                ? "Add personal rules when one person works differently from everyone around them, for example a field salesperson or someone on reduced hours."
                : "Add a group rule set when a hand-picked team works differently from its departments."
          }
          action={addButton || undefined}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <nav aria-label={`${noun} rule sets`} className="space-y-3">
            {addButton}
            <ul className="space-y-1.5">
              {items.map((rs) => (
                <li key={rs.id}>
                  <button
                    type="button"
                    aria-current={rs.id === selectedId ? "true" : undefined}
                    onClick={() => setSelectedId(rs.id)}
                    className={cn(
                      "w-full rounded-xl border px-3.5 py-3 text-left transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                      rs.id === selectedId
                        ? "border-blue-300 bg-blue-50/60"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={cn("h-2 w-2 shrink-0 rounded-full", rs.isActive ? "bg-emerald-500" : "bg-slate-300")}
                        aria-label={rs.isActive ? "On" : "Off"}
                      />
                      <span className="truncate text-sm font-medium text-slate-900">{rs.name}</span>
                    </span>
                    <span className="mt-1 block truncate text-xs text-slate-500">{coversText(rs, branch)}</span>
                    <span className="mt-0.5 block text-xs text-slate-400">
                      {rs.holidayCount} {rs.holidayCount === 1 ? "holiday" : "holidays"}
                      {!rs.isActive && ", switched off"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          <div className="min-w-0">
            {selected.data ? (
              <RuleSetEditor key={selected.data.id} detail={selected.data} access={access} branch={branch} />
            ) : (
              <Skeleton className="h-96 w-full rounded-2xl" />
            )}
          </div>
        </div>
      )}

      <RuleSetFormDialog
        scope={scope}
        open={adding}
        onOpenChange={setAdding}
        template={globalDetail.data}
        branch={branch}
        onCreated={setSelectedId}
      />
    </div>
  );
};
