import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { Moon, Plus, Search, Sun, UsersRound } from "lucide-react";
import { Badge, Button, ConfirmDialog, EmptyState, Input, toast } from "@biometric/ui";
import { shiftsApi, type AssignTarget, type AssignmentItem, type ShiftItem } from "../services/shifts.service";
import { ASSIGNMENTS_PAGE_SIZE, useAssignmentsPage, useDebounced } from "../hooks/useAssignments";
import { ChangeShiftDialog, EndAssignmentDialog, addDaysIso } from "./AssignmentActionDialogs";
import { AssignShiftDialog } from "./AssignShiftDialog";
import { ShiftCheckPanel } from "./ShiftCheckPanel";
import { AlignedTable, Pager, formatDay, type TableColumn } from "./shared";
import { SectionActions, SectionPanel, type NextStep, type SectionRights } from "./section";
import { localToday } from "@/lib/local-date";

const TARGET_LABEL: Record<AssignTarget, string> = { DEPARTMENT: "Department", GROUP: "Group", EMPLOYEE: "Employee" };
const TARGET_BADGE: Record<AssignTarget, "info" | "purple" | "success"> = { DEPARTMENT: "info", GROUP: "purple", EMPLOYEE: "success" };

const today = localToday;

interface Props {
  shifts: ShiftItem[];
  rights: SectionRights;
  next?: NextStep;
  /** The Shifts step, offered when there are none yet. */
  setupFirst?: NextStep;
}

/** Step 4: who works which shift, from when. */
export const AssignmentsSection: React.FC<Props> = ({ shifts, rights, next, setupFirst }) => {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState("");
  const search = useDebounced(searchText.trim());
  const { data: pageData, isLoading } = useAssignmentsPage(page, search);
  const assignments = pageData?.items ?? [];
  const onChanged = () => queryClient.invalidateQueries({ queryKey: ["shifts"] });

  const [assigning, setAssigning] = useState(false);
  const [deleting, setDeleting] = useState<AssignmentItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [changing, setChanging] = useState<AssignmentItem | null>(null);
  const [ending, setEnding] = useState<AssignmentItem | null>(null);

  // Finished days are locked for payroll: an assignment that has started can only be ended or
  // changed from a date; only one that has not started yet can be removed.
  const todayIso = today();
  const yesterdayIso = addDaysIso(todayIso, -1);
  const hasStarted = (a: AssignmentItem) => a.startDate <= yesterdayIso;
  const isOver = (a: AssignmentItem) => a.endDate !== null && a.endDate < todayIso;
  const onDeleteClick = (a: AssignmentItem) => (hasStarted(a) ? setEnding(a) : setDeleting(a));
  const noShifts = shifts.length === 0;
  const nightShift = new Set(shifts.filter((s) => s.crossesMidnight).map((s) => s.id));

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const res = await shiftsApi.deleteAssignment(deleting.id);
      toast.success(res.message);
      setDeleting(null);
      if (assignments.length === 1 && page > 1) setPage(page - 1);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, "Could not remove the assignment."));
    } finally {
      setIsDeleting(false);
    }
  };

  const statusOf = (a: AssignmentItem) =>
    isOver(a)
      ? { label: "Ended", variant: "neutral" as const }
      : a.startDate > todayIso
        ? { label: "Upcoming", variant: "info" as const }
        : { label: "Active", variant: "success" as const };

  const columns: TableColumn<AssignmentItem>[] = [
    {
      key: "shift",
      header: "Shift",
      cell: (r) => (
        <div className="min-w-0">
          <span className="block truncate text-sm font-semibold text-slate-900">{r.shiftName}</span>
          <span className="block truncate text-xs text-slate-500">{r.timeTableName}</span>
        </div>
      ),
    },
    {
      key: "target",
      header: "Who",
      cell: (r) => (
        <div className="min-w-0 space-y-1">
          <span className="block truncate text-sm text-slate-800">{r.targetName}</span>
          <Badge variant={TARGET_BADGE[r.targetType]}>{TARGET_LABEL[r.targetType]}</Badge>
        </div>
      ),
    },
    {
      key: "dates",
      header: "Dates",
      width: 1.2,
      cell: (r) => {
        const s = statusOf(r);
        return (
          <div className="space-y-1">
            <span className="block text-sm tabular-nums text-slate-700">
              {formatDay(r.startDate)} <span className="text-slate-400">to</span> {r.endDate ? formatDay(r.endDate) : "ongoing"}
            </span>
            <Badge variant={s.variant}>{s.label}</Badge>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      <SectionPanel
        id="assignments-title"
        title="Assignments"
        description="Give shifts to departments, groups or single employees. The most specific one wins: employee, then group, then department."
        actions={
          <SectionActions
            addLabel="Assign shift"
            onAdd={() => setAssigning(true)}
            canCreate={rights.canCreate && !noShifts}
            next={next}
            hasItems={(pageData?.total ?? 0) > 0}
          />
        }
        toolbar={
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <Input
              type="search"
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setPage(1);
              }}
              placeholder="Search shift, department, group or employee"
              aria-label="Search assignments"
              className="pl-9"
            />
          </div>
        }
      >
      <AlignedTable
        icon={Sun}
        iconFor={(a) => (nightShift.has(a.shiftId) ? { icon: Moon, tone: "violet" } : {})}
        columns={columns}
        data={assignments}
        rowLabel={(r) => `${r.shiftName} for ${r.targetName}`}
        isLoading={isLoading}
        onEdit={setChanging}
        editTitle="Change shift from a date"
        canEdit={(a) => rights.canUpdate && hasStarted(a) && !isOver(a)}
        onDelete={onDeleteClick}
        deleteTitle={(a) => (hasStarted(a) ? "End assignment" : "Remove assignment")}
        // Ending a started assignment is an update; removing one that has not started is a delete.
        canDelete={(a) => !isOver(a) && (hasStarted(a) ? rights.canUpdate : rights.canDelete)}
        showActions={rights.canUpdate || rights.canDelete}
        empty={
          search ? (
            <EmptyState icon={Search} title="No assignments match" description="Try another name, or clear the search." />
          ) : (
            <EmptyState
              icon={UsersRound}
              title="No one has a shift yet"
              description={noShifts ? "Add a shift first, then assign it here." : "Assign a shift to a department, a group or employees."}
              action={
                noShifts ? (
                  setupFirst && (
                    <Button variant="outline" size="sm" onClick={setupFirst.go}>
                      Go to {setupFirst.label.toLowerCase()}
                    </Button>
                  )
                ) : (
                  rights.canCreate && (
                    <Button variant="primary" size="sm" onClick={() => setAssigning(true)} className="gap-1.5">
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Assign shift
                    </Button>
                  )
                )
              }
            />
          )
        }
        footer={
          pageData && (
            <Pager page={pageData.page} pageSize={ASSIGNMENTS_PAGE_SIZE} total={pageData.total} onPage={setPage} noun="assignments" />
          )
        }
      />
      </SectionPanel>

      <ShiftCheckPanel />

      <AssignShiftDialog open={assigning} onOpenChange={setAssigning} shifts={shifts} onDone={onChanged} />
      <ChangeShiftDialog assignment={changing} shifts={shifts} onClose={() => setChanging(null)} onDone={onChanged} />
      <EndAssignmentDialog assignment={ending} onClose={() => setEnding(null)} onDone={onChanged} />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Remove assignment?"
        description={
          <>
            <strong className="text-slate-800">{deleting?.targetName}</strong> will no longer get{" "}
            <strong className="text-slate-800">{deleting?.shiftName}</strong>. It has not started yet, so nothing worked is affected.
          </>
        }
        confirmLabel="Remove assignment"
        onConfirm={confirmDelete}
        isLoading={isDeleting}
      />
    </div>
  );
};
