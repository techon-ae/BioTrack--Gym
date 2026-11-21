import React, { useMemo, useState } from "react";
import { AlertTriangle, Button, ConfirmDialog, DataTable, Dialog, DialogContent, DialogTitle, EmptyState, FilterBar, FilterSelect, Layers, Plus, RowMenu, SearchField, Skeleton, type ColumnDef, type RowMenuItem } from "@biometric/ui";
import { Pencil, Power, Trash2 } from "lucide-react";
import type { RuleSetSummary } from "@biometric/shared";
import { useGroupOverlaps, useRuleSet, useRuleSetList, useRuleSetMutations } from "../hooks/useRuleSets";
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
      : rs.departments.map((d) => (branch || !d.branchName ? d.name : `${d.name} (${d.branchName})`)).join(", ") || "No departments";

const NOUN: Record<AddableScope, string> = { DEPARTMENT: "department", GROUP: "group", EMPLOYEE: "personal" };

/** Department, group or personal rule sets: one table, and the settings of the chosen one open in a popup. */
export const ScopedRuleSetsTab: React.FC<ScopedRuleSetsTabProps> = ({ scope, access, globalId, branch }) => {
  const ruleSets = useRuleSetList(scope);
  const { remove, setActive } = useRuleSetMutations();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<RuleSetSummary | null>(null);
  const editing = useRuleSet(editingId);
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

  const noun = NOUN[scope];
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(
      (rs) => (status === "ALL" || (status === "ON") === rs.isActive) && (!q || rs.name.toLowerCase().includes(q) || coversText(rs, branch).toLowerCase().includes(q))
    );
  }, [items, search, status, branch]);

  const columns = useMemo<ColumnDef<RuleSetSummary>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Rule set",
        cell: ({ row }) => <span className="font-medium text-ink">{row.original.name}</span>,
      },
      {
        id: "covers",
        header: scope === "GROUP" ? "Group" : scope === "EMPLOYEE" ? "People" : "Departments",
        enableSorting: false,
        cell: ({ row }) => {
          const text = coversText(row.original, branch);
          return (
            <span className="block max-w-md truncate text-ink-2" title={text}>
              {text}
            </span>
          );
        },
      },
      {
        accessorKey: "holidayCount",
        header: "Holidays",
        cell: ({ row }) => <span className="tabular-nums text-ink-2">{row.original.holidayCount}</span>,
      },
      {
        accessorKey: "isActive",
        header: "Status",
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-2 text-sm text-ink-2">
            <span className={`h-2 w-2 rounded-full ${row.original.isActive ? "bg-emerald-500" : "bg-slate-300"}`} aria-hidden="true" />
            {row.original.isActive ? "On" : "Off"}
          </span>
        ),
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        cell: ({ row }) => {
          const rs = row.original;
          const items: RowMenuItem[] = [{ label: access.canEdit ? "Edit" : "View", icon: Pencil, onSelect: () => setEditingId(rs.id) }];
          if (access.canToggle) {
            items.push({
              label: rs.isActive ? "Switch off" : "Switch on",
              icon: Power,
              onSelect: () => setActive.mutate({ id: rs.id, isActive: !rs.isActive }),
            });
            items.push({ label: "Delete", icon: Trash2, tone: "danger", separated: true, onSelect: () => setDeleting(rs) });
          }
          return (
            <div className="flex justify-end">
              <RowMenu items={items} label={`Actions for ${rs.name}`} />
            </div>
          );
        },
      },
    ],
    [scope, branch, access.canEdit, access.canToggle, setActive]
  );

  if (ruleSets.isLoading) return <Skeleton className="h-64 w-full rounded-2xl" />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-slate-500">
          {scope === "GROUP"
            ? "A group can include people from any branch, so all group rule sets are listed."
            : `The ${noun} rule sets. Everyone they do not cover follows the next rule set, then Global.`}
        </p>
        {access.canCreate && items.length > 0 && (
          <Button size="sm" onClick={() => setAdding(true)} disabled={!globalId}>
            <Plus className="h-3.5 w-3.5" />
            Add {noun} rule set
          </Button>
        )}
      </div>

      {scope === "GROUP" && overlapCount > 0 && (
        <div role="status" className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">
              {overlapCount} {overlapCount === 1 ? "person is" : "people are"} in two or more groups with rule sets{branch ? ` in ${branch.name}` : ""}.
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
          action={
            access.canCreate ? (
              <Button size="sm" onClick={() => setAdding(true)} disabled={!globalId}>
                <Plus className="h-3.5 w-3.5" />
                Add {noun} rule set
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <FilterBar right={<SearchField value={search} onValueChange={setSearch} placeholder="Search rule sets..." />}>
            <FilterSelect label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="ALL">All statuses</option>
              <option value="ON">On</option>
              <option value="OFF">Off</option>
            </FilterSelect>
          </FilterBar>
          <DataTable columns={columns} data={visible} pageSize={10} noun="rule sets" emptyMessage="No rule sets match the filters." />
        </>
      )}

      <Dialog open={Boolean(editingId)} onOpenChange={(o) => !o && setEditingId(null)}>
        <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto p-0">
          <DialogTitle className="sr-only">Rule set settings</DialogTitle>
          {editing.data ? (
            <RuleSetEditor key={editing.data.id} detail={editing.data} access={access} branch={branch} inPopup />
          ) : (
            <div className="p-8">
              <Skeleton className="h-96 w-full rounded-2xl" />
            </div>
          )}
        </DialogContent>
      </Dialog>

      <RuleSetFormDialog scope={scope} open={adding} onOpenChange={setAdding} template={globalDetail.data} branch={branch} onCreated={setEditingId} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete rule set?"
        description={
          <>
            <strong className="text-ink">{deleting?.name}</strong> and its holidays are deleted. The people it covered follow the next rule set, and their recent days are recalculated. Days
            already saved keep their result.
          </>
        }
        confirmLabel="Delete rule set"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  );
};
