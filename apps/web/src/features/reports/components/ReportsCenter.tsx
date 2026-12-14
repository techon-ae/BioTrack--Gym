import React, { useMemo, useState } from "react";
import { Card, DataTable, Folder, Home, Search, Star, cn, formatInstantDateTime, type ColumnDef } from "@biometric/ui";
import {
  MOST_USED_REPORTS,
  REPORT_DEFINITIONS,
  REPORT_GROUPS,
  reportDefinition,
  type ReportDefinition,
  type ReportGroup,
  type ReportKind,
} from "@biometric/shared";
import { tr } from "@/i18n";

export type CenterSection = "home" | "favorites" | ReportGroup;
type Section = CenterSection;

interface Props {
  /** The category shown. It lives in the address, so a link or refresh keeps it. */
  section: CenterSection;
  onSection: (section: CenterSection) => void;
  favorites: ReportKind[];
  visited: Partial<Record<ReportKind, string>>;
  onToggleFavorite: (kind: ReportKind) => void;
  onOpen: (kind: ReportKind) => void;
}

const groupLabel =(key: ReportGroup) => REPORT_GROUPS.find((g) => g.key === key)?.label ?? key;

/**
 * The reports home: categories on the left, every report in one list on the right with its
 * category, what it shows and when you last opened it. Star a report to find it under Favorites.
 */
export const ReportsCenter: React.FC<Props> = ({ section, onSection, favorites, visited, onToggleFavorite, onOpen }) => {
  const [search, setSearch] = useState("");

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return REPORT_DEFINITIONS.filter((d) => {
      if (section === "favorites" && !favorites.includes(d.kind)) return false;
      if (section !== "home" && section !== "favorites" && d.group !== section) return false;
      return !q || [d.label, tr(d.label), d.description, tr(d.description)].some((text) => text.toLowerCase().includes(q));
    });
  }, [section, search, favorites]);

  const columns = useMemo<ColumnDef<ReportDefinition>[]>(
    () => [
      {
        id: "name",
        header: tr("Report"),
        enableSorting: false,
        cell: ({ row }) => {
          const d = row.original;
          const starred = favorites.includes(d.kind);
          return (
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleFavorite(d.kind)}
                aria-pressed={starred}
                aria-label={starred ? tr("Remove {label} from favorites", { label: tr(d.label) }) : tr("Add {label} to favorites", { label: tr(d.label) })}
                className="shrink-0 rounded-full p-1 text-slate-300 transition-colors hover:text-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <Star className={cn("h-4 w-4", starred && "fill-amber-400 text-amber-500")} />
              </button>
              <button
                type="button"
                onClick={() => onOpen(d.kind)}
                className="min-w-0 text-start font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <span className="block truncate">{tr(d.label)}</span>
              </button>
            </div>
          );
        },
      },
      {
        id: "category",
        header: tr("Category"),
        enableSorting: false,
        cell: ({ row }) => tr(groupLabel(row.original.group)),
      },
      {
        id: "about",
        header: tr("What it shows"),
        enableSorting: false,
        cell: ({ row }) => <span className="text-ink-2">{tr(row.original.description)}</span>,
      },
      {
        id: "visited",
        header: tr("Last opened"),
        enableSorting: false,
        cell: ({ row }) => {
          const at = visited[row.original.kind];
          return <span className="whitespace-nowrap text-ink-2">{at ? formatInstantDateTime(at) : "-"}</span>;
        },
      },
    ],
    [favorites, visited, onToggleFavorite, onOpen]
  );

  const title = section === "home" ? tr("All reports") : section === "favorites" ? tr("Favorites") : tr(groupLabel(section));
  const count = (g: ReportGroup) => REPORT_DEFINITIONS.filter((d) => d.group === g).length;

  const navItem = (key: Section, label: string, Icon: React.ComponentType<{ className?: string }>, badge?: number) => (
    <button
      key={key}
      type="button"
      onClick={() => onSection(key)}
      aria-current={section === key ? "page" : undefined}
      className={cn(
        "flex w-full items-center gap-3 rounded-full px-3 py-2 text-start text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
        section === key ? "bg-primary font-medium text-white" : "text-ink-2 hover:bg-row-hover hover:text-ink"
      )}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span className="flex-1 truncate">{label}</span>
      {badge !== undefined && <span className={cn("text-xs tabular-nums", section === key ? "text-white/80" : "text-ink-3")}>{badge}</span>}
    </button>
  );

  return (
    <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <Card className="h-fit space-y-4 p-3 lg:sticky lg:top-4">
        <div className="space-y-1">
          {navItem("home", tr("Home"), Home)}
          {navItem("favorites", tr("Favorites"), Star, favorites.length)}
        </div>
        <div>
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-3">{tr("Report category")}</p>
          <div className="space-y-1">{REPORT_GROUPS.map((g) => navItem(g.key, tr(g.label), Folder, count(g.key)))}</div>
        </div>
      </Card>

      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
            {title}
            <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold tabular-nums text-primary">{rows.length}</span>
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Search reports")}
              aria-label={tr("Search reports")}
              className="h-10 w-full rounded-full border border-transparent bg-white ps-10 pe-4 text-sm shadow-card placeholder:text-ink-2 focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
          </div>
        </div>
        {section === "home" && !search ? (
          <p className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm text-ink-2">
            <span className="me-1">{tr("Most used:")}</span>
            {MOST_USED_REPORTS.map((kind, i) => (
              <React.Fragment key={kind}>
                {i > 0 && <span aria-hidden="true" className="text-ink-3">·</span>}
                <button
                  type="button"
                  onClick={() => onOpen(kind)}
                  className="rounded font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  {tr(reportDefinition(kind)?.label ?? "")}
                </button>
              </React.Fragment>
            ))}
          </p>
        ) : section !== "home" && section !== "favorites" ? (
          <p className="text-sm text-ink-2">{REPORT_GROUPS.find((g) => g.key === section)?.description && tr(REPORT_GROUPS.find((g) => g.key === section)!.description)}</p>
        ) : null}
        <DataTable
          columns={columns}
          data={rows}
          pageSize={25}
          noun="reports"
          emptyMessage={section === "favorites" && !search ? tr("No favorites yet. Click the star next to a report to add it here.") : tr("No reports match.")}
        />
      </div>
    </div>
  );
};
