import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Cpu, FileText, Filter, Search, User, X, type LucideIcon } from "lucide-react";
import { Popover, PopoverAnchor, PopoverContent } from "@biometric/ui";
import { Role } from "@biometric/shared";
import { useAuth } from "../../auth/hooks/useAuth";
import type { CanFn } from "../../auth/lib/permissions";
import { membersApi } from "../../members/services/members.service";
import type { DeviceItem } from "../../devices/services/devices.service";
import { useDebouncedValue } from "@/lib/useDebouncedValue";
import { useT } from "../../../i18n";
import { FILTERABLE_PAGES, SEARCH_PAGES, matchPages } from "../lib/search-pages";

const MEMBER_RESULTS = 6;
const DEVICE_RESULTS = 4;

interface Result {
  key: string;
  group: string;
  icon: LucideIcon;
  title: string;
  detail?: string;
  /** Page to open, with the text its list should be narrowed to ("" = no filter). */
  to: string;
  filter: string;
}

export interface GlobalSearchProps {
  can: CanFn;
  activeTab: string;
  /** Title of the open page, for "Filter this page". */
  pageTitle: string;
  devices: readonly DeviceItem[];
  onOpen: (to: string, filter: string) => void;
}

/**
 * The top-bar search: type to find pages, members and devices, move with the arrow keys and press
 * Enter. On list pages the last result narrows the open list to the text instead.
 */
export const GlobalSearch: React.FC<GlobalSearchProps> = ({ can, activeTab, pageTitle, devices, onOpen }) => {
  const t = useT();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const query = text.trim();
  const debounced = useDebouncedValue(query, 250);
  const canMembers = can("members", "read");
  const isCompanyAdmin = useAuth().user?.role === Role.COMPANY_ADMIN;

  // Ctrl/Cmd + K focuses the search box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The server searches name, code, User ID, email and phone, inside the person's data access.
  const people = useQuery({
    queryKey: ["members", "global-search", debounced],
    queryFn: () => membersApi.getMembers({ search: debounced, page: 1, pageSize: MEMBER_RESULTS }),
    enabled: open && canMembers && debounced.length > 0,
    staleTime: 30_000,
  });
  const searching = canMembers && query.length > 0 && (query !== debounced || people.isFetching);

  const results = useMemo<Result[]>(() => {
    if (!query) return [];
    const q = query.toLowerCase();
    // Pages are found by their name in either language.
    const pages = SEARCH_PAGES.filter(
      (p) => (!p.companyAdminOnly || isCompanyAdmin) && (p.modules.length === 0 || p.modules.some((m) => can(m, "read")))
    ).map((p) => ({ ...p, title: t(p.title), keywords: `${p.title} ${p.keywords}` }));
    const found: Result[] = matchPages(pages, query).map((p) => ({ key: `page:${p.to}`, group: t("Pages"), icon: FileText, title: p.title, to: p.to, filter: "" }));
    // Only the answer for the text now typed, never an older one.
    if (canMembers && debounced === query) {
      for (const e of people.data?.items ?? []) {
        found.push({
          key: `member:${e.id}`,
          group: t("Members"),
          icon: User,
          title: [e.firstName, e.lastName].filter(Boolean).join(" "),
          detail: `${e.memberCode}, ${t("User ID")} ${e.devicePin}`,
          to: "members",
          filter: e.memberCode,
        });
      }
    }
    if (can("devices", "read")) {
      const matching = devices.filter((d) => [d.name, d.serialNumber, d.ipAddress ?? "", d.branchName].some((v) => v.toLowerCase().includes(q)));
      for (const d of matching.slice(0, DEVICE_RESULTS)) {
        found.push({ key: `device:${d.id}`, group: t("Devices"), icon: Cpu, title: d.name, detail: `${d.serialNumber}, ${d.branchName}`, to: "devices", filter: d.serialNumber });
      }
    }
    if (FILTERABLE_PAGES.has(activeTab)) {
      found.push({ key: "filter", group: t("This page"), icon: Filter, title: t('Filter {page} by "{query}"', { page: t(pageTitle), query }), to: activeTab, filter: query });
    }
    return found;
  }, [query, debounced, people.data, canMembers, isCompanyAdmin, can, devices, activeTab, pageTitle, t]);

  useEffect(() => setHighlighted(0), [query]);
  const index = Math.min(highlighted, Math.max(0, results.length - 1));

  const choose = (r: Result) => {
    setOpen(false);
    setText("");
    input.current?.blur();
    onOpen(r.to, r.filter);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      if (results.length) setHighlighted((index + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
    } else if (e.key === "Enter" && results[index]) {
      e.preventDefault();
      choose(results[index]);
    } else if (e.key === "Escape") {
      setOpen(false);
      setText("");
    }
  };

  const expanded = open && query.length > 0;

  return (
    <Popover open={expanded} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className="relative hidden md:block">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" aria-hidden="true" />
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-expanded={expanded}
            aria-controls={listId}
            aria-activedescendant={expanded && results[index] ? `${listId}-${index}` : undefined}
            aria-label={t("Search pages, members and devices")}
            autoComplete="off"
            placeholder={t("Search pages, staff, devices")}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
            className="h-10 w-60 2xl:w-72 rounded-full border border-transparent bg-white ps-10 pe-16 text-[13px] text-ink shadow-card placeholder:text-ink-2 focus:outline-none focus:ring-2 focus:ring-primary/15"
          />
          {text ? (
            <button
              type="button"
              onClick={() => {
                setText("");
                input.current?.focus();
              }}
              className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-3 hover:text-ink"
              aria-label={t("Clear search")}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="absolute end-2 top-1/2 -translate-y-1/2 rounded border border-line bg-white px-1.5 py-0.5 text-[10px] font-medium text-ink-3">Ctrl K</kbd>
          )}
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        sideOffset={8}
        className="max-h-[26rem] w-96 overflow-y-auto p-1.5"
        // The caret stays in the box while results show.
        onOpenAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.target === input.current && e.preventDefault()}
        onMouseDown={(e) => e.preventDefault()}
      >
        <ul id={listId} role="listbox" aria-label={t("Search results")}>
          {results.map((r, i) => {
            const Icon = r.icon;
            return (
              <React.Fragment key={r.key}>
                {(i === 0 || results[i - 1].group !== r.group) && (
                  <li role="presentation" className="px-2.5 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wider text-ink-3">
                    {r.group}
                  </li>
                )}
                <li
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === index}
                  onMouseEnter={() => setHighlighted(i)}
                  onClick={() => choose(r)}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 ${i === index ? "bg-primary-soft" : ""}`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${i === index ? "text-primary" : "text-ink-3"}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-ink">{r.title}</span>
                    {r.detail && <span className="block truncate text-[11px] text-ink-3">{r.detail}</span>}
                  </span>
                </li>
              </React.Fragment>
            );
          })}
        </ul>
        {searching && <p className="px-2.5 py-2 text-xs text-ink-3">{t("Searching members...")}</p>}
        {!searching && people.isError && <p className="px-2.5 py-2 text-xs text-rose-600">{t("Members could not be searched.")}</p>}
        {!searching && results.length === 0 && <p className="px-2.5 py-3 text-[13px] text-ink-3">{t('Nothing found for "{query}".', { query })}</p>}
      </PopoverContent>
    </Popover>
  );
};
