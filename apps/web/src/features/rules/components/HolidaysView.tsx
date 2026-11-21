import React, { useMemo, useState } from "react";
import { CalendarDays, Pencil, Plus, Trash2 } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  DataTable,
  DatePicker,
  EmptyState,
  FilterSelect,
  FormDialog,
  FormField,
  Input,
  Skeleton,
  type ColumnDef,
} from "@biometric/ui";
import { Role, validateHoliday, type HolidayItem, type RuleSetSummary } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { useRuleSet, useRuleSetList, useRuleSetMutations } from "../hooks/useRuleSets";

const SCOPE_LABEL = { GLOBAL: "Everyone (Global)", DEPARTMENT: "Department", GROUP: "Group", EMPLOYEE: "Personal" } as const;
const EMPTY = { name: "", startDate: "", endDate: "" };

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dayCount = (h: Pick<HolidayItem, "startDate" | "endDate">) =>
  Math.round((Date.parse(h.endDate) - Date.parse(h.startDate)) / 86_400_000) + 1;

/**
 * Holidays on their own page: a table of the holidays of one rule set and an Add holiday form in a dialog.
 * A holiday belongs to a rule set: Global covers everyone without a more specific rule set; department,
 * group and personal rule sets have their own list. Holidays save straight away.
 */
export const HolidaysView: React.FC<{ can: CanFn; userRole?: Role | string }> = ({ can, userRole }) => {
  const readOnly = userRole === Role.BRANCH_ADMIN || !can("policy_rules", "update");
  const globals = useRuleSetList("GLOBAL");
  const departments = useRuleSetList("DEPARTMENT");
  const groups = useRuleSetList("GROUP");
  const personal = useRuleSetList("EMPLOYEE");
  const all: RuleSetSummary[] = [
    ...(globals.data ?? []),
    ...(departments.data ?? []),
    ...(groups.data ?? []),
    ...(personal.data ?? []),
  ].filter((r) => r.isActive);

  const [picked, setPicked] = useState("");
  const id = picked || globals.data?.[0]?.id || null;
  const detail = useRuleSet(id);
  const isGlobal = detail.data?.scope === "GLOBAL";
  const holidays = detail.data?.holidays ?? [];

  const { addHoliday, updateHoliday, removeHoliday } = useRuleSetMutations();
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [touched, setTouched] = useState(false);
  const [toRemove, setToRemove] = useState<HolidayItem | null>(null);

  const complete = form.name.trim() !== "" && form.startDate !== "" && form.endDate !== "";
  const errors = complete ? validateHoliday(form) : [];
  const busy = addHoliday.isPending || updateHoliday.isPending;

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY);
    setTouched(false);
    setFormOpen(true);
  };
  const openEdit = (h: HolidayItem) => {
    setEditingId(h.id);
    setForm({ name: h.name, startDate: h.startDate, endDate: h.endDate });
    setTouched(false);
    setFormOpen(true);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!id || !complete || errors.length) return;
    const payload = { ...form, name: form.name.trim() };
    const options = { onSuccess: () => setFormOpen(false) };
    if (editingId) updateHoliday.mutate({ ruleSetId: id, holidayId: editingId, payload }, options);
    else addHoliday.mutate({ ruleSetId: id, payload }, options);
  };

  const columns = useMemo<ColumnDef<HolidayItem>[]>(() => {
    const base: ColumnDef<HolidayItem>[] = [
      {
        accessorKey: "name",
        header: "Holiday",
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-primary">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-ink">{row.original.name}</span>
          </div>
        ),
      },
      { id: "from", header: "From", cell: ({ row }) => <span className="whitespace-nowrap text-sm text-ink-2">{formatDate(row.original.startDate)}</span> },
      { id: "to", header: "To", cell: ({ row }) => <span className="whitespace-nowrap text-sm text-ink-2">{formatDate(row.original.endDate)}</span> },
      {
        id: "days",
        header: "Days",
        cell: ({ row }) => <span className="text-sm font-medium text-ink">{dayCount(row.original)}</span>,
      },
    ];
    if (readOnly) return base;
    return [
      ...base,
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            <Button variant="ghost" size="sm" aria-label={`Edit ${row.original.name}`} onClick={() => openEdit(row.original)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button variant="ghost" size="sm" aria-label={`Remove ${row.original.name}`} onClick={() => setToRemove(row.original)}>
              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
            </Button>
          </div>
        ),
      },
    ];
    // openEdit only sets state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly]);

  if (globals.isLoading) return <Skeleton className="h-64 w-full" />;
  if (!id) {
    return <EmptyState title="No rule set yet" description="Holidays belong to the company's Global rules, which are not set up yet." />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {all.length > 1 ? (
          <FilterSelect label="Holidays of" value={id} onChange={(e) => setPicked(e.target.value)}>
            {all.map((r) => (
              <option key={r.id} value={r.id}>
                {r.scope === "GLOBAL" ? SCOPE_LABEL.GLOBAL : `${SCOPE_LABEL[r.scope]}: ${r.name}`}
                {r.holidayCount ? ` (${r.holidayCount})` : ""}
              </option>
            ))}
          </FilterSelect>
        ) : (
          <span />
        )}
        {!readOnly && (
          <Button size="sm" onClick={openAdd} className="gap-1.5">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add holiday
          </Button>
        )}
      </div>

      {!isGlobal && detail.data && (
        <p className="text-xs text-ink-2">Holidays are not copied from Global: add every holiday the people in this rule set should get.</p>
      )}

      {detail.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <DataTable
          columns={columns}
          data={holidays}
          pageSize={20}
          emptyMessage={readOnly ? "No holidays yet." : "No holidays yet. Press Add holiday to create the first one."}
        />
      )}

      <FormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        size="md"
        title={editingId ? "Edit holiday" : "Add holiday"}
        description="Days off for everyone who follows these rules. Holidays save straight away."
        onSubmit={submit}
        submitLabel={editingId ? "Save holiday" : "Add holiday"}
        loadingLabel="Saving..."
        isLoading={busy}
      >
        <div className="space-y-4">
          <FormField label="Holiday name" htmlFor="holiday-name" required>
            <Input
              id="holiday-name"
              value={form.name}
              maxLength={150}
              placeholder="Eid al-Fitr"
              autoFocus
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="From" htmlFor="holiday-start" required>
              <DatePicker
                id="holiday-start"
                value={form.startDate}
                onChange={(v) => {
                  // One-day holidays are the usual case: keep "To" in step unless it is already later.
                  setForm((f) => ({ ...f, startDate: v, endDate: !f.endDate || f.endDate < v ? v : f.endDate }));
                }}
              />
            </FormField>
            <FormField
              label="To (last day)"
              htmlFor="holiday-end"
              required
              error={errors[0]}
              hint={errors[0] ? undefined : "Same as From for a one-day holiday."}
            >
              <DatePicker id="holiday-end" value={form.endDate} min={form.startDate || undefined} onChange={(v) => setForm((f) => ({ ...f, endDate: v }))} />
            </FormField>
          </div>
          {touched && !complete && <p className="text-xs text-rose-600">Enter a name and both dates.</p>}
        </div>
      </FormDialog>

      <ConfirmDialog
        open={toRemove !== null}
        onOpenChange={(open) => !open && setToRemove(null)}
        title={`Remove ${toRemove?.name ?? "holiday"}?`}
        description="Those days become normal working days again for people under this rule set."
        confirmLabel="Remove holiday"
        isLoading={removeHoliday.isPending}
        onConfirm={() => toRemove && id && removeHoliday.mutate({ ruleSetId: id, holidayId: toRemove.id }, { onSuccess: () => setToRemove(null) })}
      />
    </div>
  );
};
