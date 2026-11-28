import React, { useMemo, useState } from "react";
import { CalendarDays, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, Button, ConfirmDialog, DataTable, FilterBar, FilterSelect, Skeleton, type ColumnDef } from "@biometric/ui";
import { Role, type HolidayListItem } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { localToday } from "@/lib/local-date";
import { useAllHolidays, useRuleSetMutations } from "../hooks/useRuleSets";
import { APPLIES_TO, HolidayDialog } from "./HolidayDialog";

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dayCount = (h: Pick<HolidayListItem, "startDate" | "endDate">) =>
  Math.round((Date.parse(h.endDate) - Date.parse(h.startDate)) / 86_400_000) + 1;
const daysFrom = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** "Everyone", the one name, or the first name and how many more. */
function appliesToText(h: HolidayListItem): string {
  if (h.appliesTo === "ALL") return "Everyone";
  const [first, ...rest] = h.targets;
  if (!first) return "Nobody";
  return rest.length ? `${first.name} +${rest.length} more` : first.name;
}

/**
 * Every holiday of the company in one table, upcoming first and past ones faded. Each holiday says who
 * gets the day off: everyone, or chosen departments, groups or employees. Holidays save straight away.
 */
export const HolidaysView: React.FC<{ can: CanFn; userRole?: Role | string }> = ({ can, userRole }) => {
  const readOnly = userRole === Role.BRANCH_ADMIN || !can("policy_rules", "update");
  const holidaysQuery = useAllHolidays();

  const today = localToday();
  const all = holidaysQuery.data;
  const years = useMemo(() => [...new Set((all ?? []).flatMap((h) => [h.startDate.slice(0, 4), h.endDate.slice(0, 4)]))].sort(), [all]);
  const [year, setYear] = useState("ALL");
  const [who, setWho] = useState("ANY");

  /** Upcoming (and running) first, soonest first; then past ones, most recent first. */
  const rows = useMemo(() => {
    const list = (all ?? []).filter(
      (h) => (year === "ALL" || h.startDate.startsWith(year) || h.endDate.startsWith(year)) && (who === "ANY" || h.appliesTo === who),
    );
    const upcoming = list.filter((h) => h.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
    const past = list.filter((h) => h.endDate < today).sort((a, b) => b.startDate.localeCompare(a.startDate));
    return [...upcoming, ...past];
  }, [all, year, who, today]);

  const { removeHoliday } = useRuleSetMutations();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<HolidayListItem | null>(null);
  const [toRemove, setToRemove] = useState<HolidayListItem | null>(null);

  const openForm = (holiday: HolidayListItem | null) => {
    setEditing(holiday);
    setFormOpen(true);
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
            <span title={row.original.targets.map((t) => t.name).join(", ")}>
              <Badge variant={row.original.appliesTo === "ALL" ? "success" : "info"} size="sm">
                {appliesToText(row.original)}
              </Badge>
            </span>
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
            <Button variant="ghost" size="sm" aria-label={`Edit ${row.original.name}`} onClick={() => openForm(row.original)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button variant="ghost" size="sm" aria-label={`Remove ${row.original.name}`} onClick={() => setToRemove(row.original)}>
              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
            </Button>
          </div>
        ),
      },
    ];
    // openForm only sets state
     
  }, [readOnly, today]);

  if (holidaysQuery.isLoading) return <Skeleton className="h-64 w-full" />;

  return (
    <div className="space-y-4">
      <FilterBar
        right={
          !readOnly && (
            <Button size="sm" onClick={() => openForm(null)} className="gap-1.5">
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
        <FilterSelect label="Applies to" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="ANY">Any audience</option>
          {APPLIES_TO.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </FilterSelect>
      </FilterBar>

      <DataTable
        columns={columns}
        data={rows}
        pageSize={20}
        emptyMessage={readOnly ? "No holidays yet." : "No holidays yet. Press Add holiday to create the first one."}
      />

      <HolidayDialog open={formOpen} onOpenChange={setFormOpen} editing={editing} />

      <ConfirmDialog
        open={toRemove !== null}
        onOpenChange={(open) => !open && setToRemove(null)}
        title={`Remove ${toRemove?.name ?? "holiday"}?`}
        description="Those days become normal working days again for the people it applied to."
        confirmLabel="Remove holiday"
        isLoading={removeHoliday.isPending}
        onConfirm={() => toRemove && removeHoliday.mutate(toRemove.id, { onSuccess: () => setToRemove(null) })}
      />
    </div>
  );
};
