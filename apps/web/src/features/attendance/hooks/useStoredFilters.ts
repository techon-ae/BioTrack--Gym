import { useEffect, useState } from "react";
import { presetRange, type RangePreset } from "../lib/dates";
import type { FilterState } from "../components/AttendanceFilters";
import { emptyFilters } from "../components/AttendanceFilters";
import type { AttendanceSort } from "../services/attendance.service";

const KEY = "biometric-attendance-filters";
const SORTS: AttendanceSort[] = ["date:asc", "date:desc", "name:asc", "name:desc", "in:asc", "in:desc", "worked:asc", "worked:desc"];
const PRESETS: RangePreset[] = ["today", "yesterday", "week", "month", "custom"];

interface Stored {
  filters: FilterState;
  /** null = automatic: by name for one day, newest day first for a range. */
  sort: AttendanceSort | null;
}

/** Saved filters, checked field by field; anything odd falls back to the default. Dates of a
 *  quick pick are worked out again, so "Today" means today, not the day it was saved. */
function read(): Stored {
  const fallback: Stored = { filters: emptyFilters(), sort: null };
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<Stored> | null;
    const f = raw?.filters;
    if (!f || !PRESETS.includes(f.preset as RangePreset)) return fallback;
    const preset = f.preset as RangePreset;
    const dates =
      preset === "custom" && typeof f.from === "string" && typeof f.to === "string"
        ? { from: f.from, to: f.to }
        : presetRange(preset === "custom" ? "today" : preset);
    return {
      filters: {
        preset,
        ...dates,
        search: "",
        departmentId: typeof f.departmentId === "string" ? f.departmentId : "",
        attention: f.attention === true,
        late: f.late === true,
      },
      // "name:asc" used to be the saved default, so it counts as "not chosen".
      sort: SORTS.includes(raw?.sort as AttendanceSort) && raw?.sort !== "name:asc" ? (raw!.sort as AttendanceSort) : fallback.sort,
    };
  } catch {
    return fallback;
  }
}

/** The attendance filters and sort, remembered in this browser (the search box is not). */
export function useStoredFilters() {
  const [initial] = useState(read);
  const [filters, setFilters] = useState<FilterState>(initial.filters);
  const [sort, setSort] = useState<AttendanceSort | null>(initial.sort);

  useEffect(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ filters: { ...filters, search: "" }, sort }));
    } catch {
      // Storage blocked (private window): filters simply are not remembered.
    }
  }, [filters, sort]);

  return { filters, setFilters, sort, setSort };
}
