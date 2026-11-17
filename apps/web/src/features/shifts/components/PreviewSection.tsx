import React, { useMemo, useState } from "react";
import { ShiftCheckPanel } from "./ShiftCheckPanel";
import { Button, CalendarDays, CheckCircle2, EmptyState, Pagination, Skeleton, cn } from "@biometric/ui";
import { useDebouncedValue } from "@/lib/useDebouncedValue";
import { usePreview, usePreviewFilters } from "../hooks/usePreview";
import { rangeFor, rangeLabel, shortCodes, stepAnchor, todayIso, type PreviewView } from "../lib/preview-calendar";
import { PreviewGrid } from "./PreviewGrid";
import { PreviewLegend } from "./PreviewLegend";
import { PreviewSummary } from "./PreviewSummary";
import { PreviewToolbar } from "./PreviewToolbar";
import { SectionPanel } from "./section";

const PAGE_SIZE = 50;

/**
 * Step 5: the schedule that results from everything above, as a calendar to check. It opens on
 * this week and the branch picked in the header, answers "how many work each day, and who has a
 * problem" first, and shows the details of a day on click. Nothing is saved here.
 */
export const PreviewSection: React.FC<{
  branchId?: string | null;
  /** Opens the Assign people step (from a day with no shift or a clash). */
  onOpenAssignments?: () => void;
}> = ({ branchId: headerBranch = null, onOpenAssignments }) => {
  const today = useMemo(todayIso, []);
  const [view, setView] = useState<PreviewView>("week");
  const [anchor, setAnchor] = useState(today);
  const [branchId, setBranchId] = useState(headerBranch ?? "");
  const [departmentId, setDepartmentId] = useState("");
  const [searchText, setSearchText] = useState("");
  const [attention, setAttention] = useState(false);
  const search = useDebouncedValue(searchText.trim());

  // Picking another branch in the header moves the preview with it.
  const [headerSeen, setHeaderSeen] = useState(headerBranch);
  if (headerSeen !== headerBranch) {
    setHeaderSeen(headerBranch);
    setBranchId(headerBranch ?? "");
    setDepartmentId("");
  }

  const { from, to } = rangeFor(view, anchor);
  // Any change of days or filters starts again from the first page.
  const filterKey = [from, to, branchId, departmentId, search, attention].join("|");
  const [paging, setPaging] = useState({ key: filterKey, page: 1 });
  const page = paging.key === filterKey ? paging.page : 1;

  const filters = usePreviewFilters();
  const branchName = new Map(filters.branches.map((b) => [b.id, b.name]));
  const departments = filters.departments
    .filter((d) => d.isActive && (!branchId || d.branchId === branchId))
    .map((d) => ({ id: d.id, name: branchId ? d.name : `${d.name} (${branchName.get(d.branchId) ?? "branch"})` }));

  const { data, isLoading, isError, error, isFetching, isPlaceholderData } = usePreview({
    from,
    to,
    page,
    pageSize: PAGE_SIZE,
    branchId: branchId || undefined,
    departmentId: departmentId || undefined,
    search: search || undefined,
    attention,
  });
  const codes = useMemo(() => shortCodes(data?.shifts ?? []), [data]);

  const toolbar = (
    <PreviewToolbar
      view={view}
      onView={setView}
      rangeLabel={rangeLabel(view, from, to)}
      onStep={(step) => setAnchor((a) => stepAnchor(view, a, step))}
      onToday={() => setAnchor(today)}
      showsToday={from <= today && today <= to}
      search={searchText}
      onSearch={setSearchText}
      branchId={branchId}
      onBranch={(id) => {
        setBranchId(id);
        setDepartmentId("");
      }}
      branches={filters.branches}
      departmentId={departmentId}
      onDepartment={setDepartmentId}
      departments={departments}
    />
  );

  return (
    <>
      <SectionPanel
        id="preview-title"
        title="Calendar"
        toolbar={toolbar}
      >
        <div className="space-y-3 border-b border-slate-100 px-5 py-3">
          <PreviewSummary summary={isError ? undefined : data?.summary} loading={isLoading} attention={attention} onAttention={setAttention} />
          {/* The week needs no key: a click on a day names its shift. The month's short codes do. */}
          {!isError && data && data.employees.length > 0 && view === "month" && <PreviewLegend data={data} view={view} codes={codes} />}
        </div>

        {isError ? (
          <p role="alert" className="m-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error instanceof Error ? error.message : "Could not load the preview."}
          </p>
        ) : isLoading || !data ? (
          <div className="space-y-2 p-4" aria-busy="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : data.employees.length === 0 ? (
          attention ? (
            <EmptyState
              icon={CheckCircle2}
              title="Nothing needs attention"
              description="Everyone in this list has a shift on every working day, and no shifts clash."
              action={
                <Button variant="outline" size="sm" onClick={() => setAttention(false)}>
                  Show everyone
                </Button>
              }
            />
          ) : (
            <EmptyState icon={CalendarDays} title="No one matches these filters" description="Clear the search or pick another branch or department." />
          )
        ) : (
          <div className={cn("transition-opacity", isFetching && isPlaceholderData && "opacity-60")} aria-busy={isFetching && isPlaceholderData}>
            <PreviewGrid data={data} view={view} codes={codes} today={today} onOpenAssignments={onOpenAssignments} />
            <div className="border-t border-slate-100 px-4 py-2.5 empty:hidden">
              <Pagination
                page={data.page}
                pageCount={Math.max(1, Math.ceil(data.total / data.pageSize))}
                pageSize={data.pageSize}
                total={data.total}
                onPageChange={(p) => setPaging({ key: filterKey, page: p })}
                noun={attention ? "people who need attention" : "people"}
              />
            </div>
            <p className="border-t border-slate-100 px-5 py-2.5 text-xs text-slate-500">
              Click any day for details. Finished days show what was saved when the day was locked; today and later follow the current settings.
            </p>
          </div>
        )}
      </SectionPanel>
      <ShiftCheckPanel />
    </>
  );
};
