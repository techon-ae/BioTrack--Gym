import React, { useMemo, useState } from "react";
import { Card, ChevronRight, EmptyState, Home, Search, Star, cn, formatInstantDateTime } from "@biometric/ui";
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
import { GROUP_STYLE, REPORT_ICON } from "../lib/report-icons";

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

const groupLabel = (key: ReportGroup) => REPORT_GROUPS.find((g) => g.key === key)?.label ?? key;

/**
 * The reports home: categories on the left, the reports on the right as one list per category
 * (icon, name, what it shows, when you last opened it). Star a report to find it under Favorites.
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

  /** Home groups the reports by category; a category, favorites or a search shows one flat list. */
  const sections = useMemo(() => {
    if (section === "home" && !search.trim()) {
      return REPORT_GROUPS.map((g) => ({
        key: g.key as string,
        title: tr(g.label),
        about: g.description ? tr(g.description) : "",
        items: rows.filter((d) => d.group === g.key),
      })).filter((g) => g.items.length > 0);
    }
    return [{ key: "flat", title: "", about: "", items: rows }];
  }, [rows, section, search]);

  const title = section === "home" ? tr("All reports") : section === "favorites" ? tr("Favorites") : tr(groupLabel(section));
  const count = (g: ReportGroup) => REPORT_DEFINITIONS.filter((d) => d.group === g).length;

  const navItem = (key: Section, label: string, Icon: React.ComponentType<{ className?: string }>, badge?: number, tint?: string) => (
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
      {tint ? (
        <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full", section === key ? "bg-white/20 text-white" : tint)}>
          <Icon className="h-3.5 w-3.5" />
        </span>
      ) : (
        <Icon className="h-4 w-4 shrink-0" />
      )}
      <span className="flex-1 truncate">{label}</span>
      {badge !== undefined && <span className={cn("text-xs tabular-nums", section === key ? "text-white/80" : "text-ink-3")}>{badge}</span>}
    </button>
  );

  const renderRow = (d: ReportDefinition) => {
    const starred = favorites.includes(d.kind);
    const Icon = REPORT_ICON[d.kind];
    const at = visited[d.kind];
    return (
      <div key={d.kind} className="group flex items-center gap-1 pe-3 transition-colors hover:bg-row-hover">
        <button
          type="button"
          onClick={() => onToggleFavorite(d.kind)}
          aria-pressed={starred}
          aria-label={starred ? tr("Remove {label} from favorites", { label: tr(d.label) }) : tr("Add {label} to favorites", { label: tr(d.label) })}
          className="ms-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-300 transition-colors hover:text-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <Star className={cn("h-4 w-4", starred && "fill-amber-400 text-amber-500")} />
        </button>
        <button
          type="button"
          onClick={() => onOpen(d.kind)}
          className="flex min-w-0 flex-1 items-center gap-4 rounded-lg py-3.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", GROUP_STYLE[d.group].tint)}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-ink">{tr(d.label)}</span>
            <span className="block truncate text-sm text-ink-2">{tr(d.description)}</span>
          </span>
          <span className="hidden shrink-0 text-end text-xs text-ink-3 sm:block">
            {at ? tr("Opened {when}", { when: formatInstantDateTime(at) }) : tr("Not opened yet")}
          </span>
          <ChevronRight
            className="h-4 w-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
            aria-hidden="true"
          />
        </button>
      </div>
    );
  };

  const groupAbout = section !== "home" && section !== "favorites" ? REPORT_GROUPS.find((g) => g.key === section)?.description : undefined;

  return (
    <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <Card className="h-fit space-y-4 p-3 lg:sticky lg:top-4">
        <div className="space-y-1">
          {navItem("home", tr("Home"), Home)}
          {navItem("favorites", tr("Favorites"), Star, favorites.length)}
        </div>
        <div>
          <p className="px-3 pb-1 text-xs font-medium text-ink-3">{tr("Report category")}</p>
          <div className="space-y-1">
            {REPORT_GROUPS.map((g) => navItem(g.key, tr(g.label), GROUP_STYLE[g.key].icon, count(g.key), GROUP_STYLE[g.key].tint))}
          </div>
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
          <div className="flex flex-wrap items-center gap-2">
            <span className="me-1 text-sm text-ink-2">{tr("Most used")}</span>
            {MOST_USED_REPORTS.map((kind) => {
              const Icon = REPORT_ICON[kind];
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => onOpen(kind)}
                  className="inline-flex h-9 items-center gap-2 rounded-full bg-white px-3.5 text-sm font-medium text-ink shadow-card transition-colors hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {tr(reportDefinition(kind)?.label ?? "")}
                </button>
              );
            })}
          </div>
        ) : groupAbout ? (
          <p className="text-sm text-ink-2">{tr(groupAbout)}</p>
        ) : null}

        {rows.length === 0 ? (
          <Card className="p-6">
            <EmptyState
              title={section === "favorites" && !search ? tr("No favorites yet") : tr("No reports match")}
              description={section === "favorites" && !search ? tr("Click the star next to a report to add it here.") : tr("Try a different word.")}
            />
          </Card>
        ) : (
          sections.map((g) => (
            <section key={g.key} aria-label={g.title || undefined}>
              {g.title && (
                <div className="mb-2 flex items-baseline gap-3 px-1">
                  <h3 className="text-sm font-semibold text-ink">{g.title}</h3>
                  {g.about && <p className="truncate text-sm text-ink-3">{g.about}</p>}
                </div>
              )}
              <Card className="divide-y divide-slate-100 overflow-hidden p-0">{g.items.map(renderRow)}</Card>
            </section>
          ))
        )}
      </div>
    </div>
  );
};
