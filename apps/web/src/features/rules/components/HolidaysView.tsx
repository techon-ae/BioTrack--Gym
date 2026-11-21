import React, { useMemo, useState } from "react";
import { CalendarDays, Pencil, Plus, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  DatePicker,
  EmptyState,
  FilterBar,
  FilterSelect,
  FormDialog,
  FormField,
  Input,
  Select,
  Skeleton,
  type ColumnDef,
} from "@biometric/ui";
import { Role, validateHoliday, type HolidayListItem, type RuleSetSummary } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { localToday } from "@/lib/local-date";
import { useAllHolidays, useRuleSetList, useRuleSetMutations } from "../hooks/useRuleSets";

const SCOPE_LABEL = { GLOBAL: "Everyone", DEPARTMENT: "Department", GROUP: "Group", EMPLOYEE: "Personal" } as const;
const EMPTY = { ruleSetId: "", name: "", startDate: "", endDate: "" };

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dayCount = (h: Pick<HolidayListItem, "startDate" | "endDate">) =>
  Math.round((Date.parse(h.endDate) - Date.parse(h.startDate)) / 86_400_000) + 1;
const daysFrom = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** "Everyone" or the department, group or person set the holiday belongs to. */
const appliesTo = (h: Pick<HolidayListItem, "scope" | "ruleSetName">) => (h.scope === "GLOBAL" ? "Everyone" : h.ruleSetName);

/**
 * Every holiday of the company in one table, upcoming first and past ones faded. Each holiday says who
 * it applies to (Everyone, or a department, group or personal rule set). Holidays save straight away.
 */
export const HolidaysView: React.FC<{ can: CanFn; userRole?: Role | string }> = ({ can, userRole }) => {
  const readOnly = userRole === Role.BRANCH_ADMIN || !can("policy_rules", "update");
  const holidaysQuery = useAllHolidays();
  const globals = useRuleSetList("GLOBAL");
  const departments = useRuleSetList("DEPARTMENT");
  const groups = useRuleSetList("GROUP");
  const personal = useRuleSetList("EMPLOYEE");
  const ruleSets: RuleSetSummary[] = [
    ...(globals.data ?? []),
    ...(departments.data ?? []),
    ...(groups.data ?? []),
    ...(personal.data ?? []),
  ].filter((r) => r.isActive);
  const globalId = globals.data?.[0]?.id ?? "";

  const today = localToday();
  const all = holidaysQuery.data;
  const years = useMemo(() => [...new Set((all ?? []).flatMap((h) => [h.startDate.slice(0, 4), h.endDate.slice(0, 4)]))].sort(), [all]);
  const [year, setYear] = useState("ALL");
  const [who, setWho] = useState("ALL");

  /** Upcoming (and running) first, soonest first; then past ones, most recent first. */
  const rows = useMemo(() => {
    const list = (all ?? []).filter(
      (h) => (year === "ALL" || h.startDate.startsWith(year) || h.endDate.startsWith(year)) && (who === "ALL" || h.ruleSetId === who),
    );
    const upcoming = list.filter((h) => h.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
    const past = list.filter((h) => h.endDate < today).sort((a, b) => b.startDate.localeCompare(a.startDate));
    return [...upcoming, ...past];
  }, [all, year, who, today]);

  const { addHoliday, updateHoliday, removeHoliday } = useRuleSetMutations();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<HolidayListItem | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [touched, setTouched] = useState(false);
  const [toRemove, setToRemove] = useState<HolidayListItem | null>(null);

  const complete = form.name.trim() !== "" && form.startDate !== "" && form.endDate !== "" && form.ruleSetId !== "";
  const errors = form.startDate && form.endDate && form.name.trim() ? validateHoliday(form) : [];
  const busy = addHoliday.isPending || updateHoliday.isPending;

  const openAdd = () => {
    setEditing(null);
    setForm({ ...EMPTY, ruleSetId: globalId });
    setTouched(false);
    setFormOpen(true);
  };
  const openEdit = (h: HolidayListItem) => {
    setEditing(h);
    setForm({ ruleSetId: h.ruleSetId, name: h.name, startDate: h.startDate, endDate: h.endDate });
    setTouched(false);
    setFormOpen(true);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!complete || errors.length) return;
    const payload = { name: form.name.trim(), startDate: form.startDate, endDate: form.endDate };
    const options = { onSuccess: () => setFormOpen(false) };
    if (editing) updateHoliday.mutate({ ruleSetId: editing.ruleSetId, holidayId: editing.id, payload }, options);
    else addHoliday.mutate({ ruleSetId: form.ruleSetId, payload }, options);
  };

  const columns = useMemo<ColumnDef<HolidayListItem>[]>(() => {
    const past = (h: HolidayListItem) => h.endDate < today;
    const base: ColumnDef<HolidayListItem>[] = [
      {
        accessorKey: "name",
        header: "Holiday",
        cell: ({ row }) => {
          const h = row.original;
          const ongoing = h.startDate <= today && h.endDate >= today;
          const away = daysFrom(today, h.startDate);
          return (
            <div className={`flex items-center gap-2.5 ${past(h) ? "opacity-55" : ""}`}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <span className="block text-sm font-semibold text-ink">{h.name}</span>
                <span className="block text-[11px] text-ink-3">
                  {ongoing ? "Happening now" : past(h) ? "Past" : away === 1 ? "Tomorrow" : `In ${away} days`}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        id: "who",
        header: "Applies to",
        cell: ({ row }) => (
          <span className={past(row.original) ? "opacity-55" : ""}>
            <Badge variant={row.original.scope === "GLOBAL" ? "success" : "info"} size="sm">
              {appliesTo(row.original)}
            </Badge>
          </span>
        ),
      },
      {
        id: "from",
        header: "From",
        cell: ({ row }) => <span className={`whitespace-nowrap text-sm text-ink-2 ${past(row.original) ? "opacity-55" : ""}`}>{formatDate(row.original.startDate)}</span>,
      },
      {
        id: "to",
        header: "To",
        cell: ({ row }) => <span className={`whitespace-nowrap text-sm text-ink-2 ${past(row.original) ? "opacity-55" : ""}`}>{formatDate(row.original.endDate)}</span>,
      },
      {
        id: "days",
        header: "Days",
        cell: ({ row }) => <span className={`text-sm font-medium text-ink ${past(row.original) ? "opacity-55" : ""}`}>{dayCount(row.original)}</span>,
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
  }, [readOnly, today]);

  if (holidaysQuery.isLoading || globals.isLoading) return <Skeleton className="h-64 w-full" />;
  if (!globalId) {
    return <EmptyState title="No rule set yet" description="Holidays belong to the company's Global rules, which are not set up yet." />;
  }

  const whoOptions = [...new Map((all ?? []).map((h) => [h.ruleSetId, h])).values()];

  return (
    <div className="space-y-4">
      <FilterBar
        right={
          !readOnly && (
            <Button size="sm" onClick={openAdd} className="gap-1.5">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add holiday
            </Button>
          )
        }
      >
        <FilterSelect label="Year" value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="ALL">All years</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </FilterSelect>
        {whoOptions.length > 1 && (
          <FilterSelect label="Applies to" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="ALL">Everyone and others</option>
            {whoOptions.map((h) => (
              <option key={h.ruleSetId} value={h.ruleSetId}>
                {appliesTo(h)}
              </option>
            ))}
          </FilterSelect>
        )}
      </FilterBar>

      <DataTable
        columns={columns}
        data={rows}
        pageSize={20}
        emptyMessage={readOnly ? "No holidays yet." : "No holidays yet. Press Add holiday to create the first one."}
      />

      <FormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        size="md"
        title={editing ? "Edit holiday" : "Add holiday"}
        description="A day off. Holidays save straight away."
        onSubmit={submit}
        submitLabel={editing ? "Save holiday" : "Add holiday"}
        loadingLabel="Saving..."
        isLoading={busy}
      >
        <div className="space-y-4">
          <FormField label="Holiday name" htmlFor="holiday-name" required>
            <Input id="holiday-name" value={form.name} maxLength={150} placeholder="Eid al-Fitr" autoFocus onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </FormField>
          <FormField
            label="Applies to"
            htmlFor="holiday-who"
            required
            hint={editing ? "A holiday cannot move to other people. Remove it and add it again." : "Everyone, or only the people of one department, group or personal rule set."}
          >
            <Select id="holiday-who" value={form.ruleSetId} disabled={editing !== null} onChange={(e) => setForm((f) => ({ ...f, ruleSetId: e.target.value }))}>
              {ruleSets.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.scope === "GLOBAL" ? "Everyone" : `${SCOPE_LABEL[r.scope]}: ${r.name}`}
                </option>
              ))}
            </Select>
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="From" htmlFor="holiday-start" required>
              <DatePicker
                id="holiday-start"
                value={form.startDate}
                onChange={(v) => setForm((f) => ({ ...f, startDate: v, endDate: !f.endDate || f.endDate < v ? v : f.endDate }))}
              />
            </FormField>
            <FormField label="To (last day)" htmlFor="holiday-end" required error={errors[0]} hint={errors[0] ? undefined : "Same as From for a one-day holiday."}>
              <DatePicker id="holiday-end" value={form.endDate} min={form.startDate || undefined} onChange={(v) => setForm((f) => ({ ...f, endDate: v }))} />
            </FormField>
          </div>
          {touched && !complete && <p className="text-xs text-rose-600">Enter a name, who it applies to, and both dates.</p>}
        </div>
      </FormDialog>

      <ConfirmDialog
        open={toRemove !== null}
        onOpenChange={(open) => !open && setToRemove(null)}
        title={`Remove ${toRemove?.name ?? "holiday"}?`}
        description="Those days become normal working days again for the people it applied to."
        confirmLabel="Remove holiday"
        isLoading={removeHoliday.isPending}
        onConfirm={() => toRemove && removeHoliday.mutate({ ruleSetId: toRemove.ruleSetId, holidayId: toRemove.id }, { onSuccess: () => setToRemove(null) })}
      />
    </div>
  );
};
