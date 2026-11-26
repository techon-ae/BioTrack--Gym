import React, { useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { Clock, Moon, Plus, Sun } from "lucide-react";
import { Button, ConfirmDialog, EmptyState, toast } from "@biometric/ui";
import { shiftsApi, type BreakItem, type ShiftItem, type TimeTableItem } from "../services/shifts.service";
import { DayBar } from "./DayBar";
import { TimeTableDialog } from "./TimeTableDialog";
import { AlignedTable, TimeRange, formatDuration, spanMinutes, type TableColumn, clock12 } from "./shared";
import { SectionActions, SectionPanel, type NextStep, type SectionRights } from "./section";

interface Props {
  timeTables: TimeTableItem[];
  breaks: BreakItem[];
  /** To show which shifts use each timetable (it cannot be deleted while one does). */
  shifts: ShiftItem[];
  isLoading: boolean;
  onChanged: () => void;
  rights: SectionRights;
  next?: NextStep;
}

const workedMinutes = (t: TimeTableItem) =>
  spanMinutes(t.startTime, t.endTime, t.crossesMidnight) - t.breaks.reduce((sum, b) => sum + spanMinutes(b.startTime, b.endTime), 0);

/** Step 2: timetable (start, end) with the breaks taken during them. */
export const TimeTablesSection: React.FC<Props> = ({ timeTables, breaks, shifts, isLoading, onChanged, rights, next }) => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<TimeTableItem | null>(null);
  const [deleting, setDeleting] = useState<TimeTableItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const usedBy = (t: TimeTableItem) => shifts.filter((s) => s.timeTableId === t.id);

  const openAdd = () => {
    setEditing(null);
    setDialogOpen(true);
  };
  const openEdit = (t: TimeTableItem) => {
    setEditing(t);
    setDialogOpen(true);
  };
  /** A timetable a shift still uses cannot be deleted: say so straight away instead of failing. */
  const askDelete = (t: TimeTableItem) => {
    const users = usedBy(t);
    if (users.length > 0) {
      toast.error(`${t.name} is used by ${users.map((s) => s.name).join(", ")}. Give those shifts other hours first.`);
      return;
    }
    setDeleting(t);
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const res = await shiftsApi.deleteTimeTable(deleting.id);
      toast.success(res.message);
      setDeleting(null);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, "Could not delete the timetable."));
    } finally {
      setIsDeleting(false);
    }
  };

  const columns: TableColumn<TimeTableItem>[] = [
    {
      key: "name",
      header: "Timetable",
      cell: (r) => (
        <div className="min-w-0">
          <span className="block truncate text-sm font-semibold text-slate-900">{r.name}</span>
          <span className="block text-xs text-slate-500">
            {r.flexible ? `Flexible: ${formatDuration(r.fullDayMinutes ?? 0)} to work, any time in the window` : `${formatDuration(workedMinutes(r))} worked`}
          </span>
          {!r.flexible && (r.checkInStart || r.checkInEnd || r.checkOutEnd) && (
            <span className="block text-xs text-slate-400">
              {[
                r.checkInStart && `In from ${clock12(r.checkInStart)}`,
                r.checkInEnd && `on time until ${clock12(r.checkInEnd)}`,
                r.checkOutEnd && `last out ${clock12(r.checkOutEnd)}`,
              ]
                .filter(Boolean)
                .join(", ")}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "hours",
      header: "Hours",
      cell: (r) => <TimeRange start={r.startTime} end={r.endTime} nextDay={r.crossesMidnight} />,
    },
    {
      key: "day",
      header: "Across the day",
      width: 1.3,
      cell: (r) => <DayBar start={r.startTime} end={r.endTime} breaks={r.breaks} className="max-w-56" />,
    },
    {
      key: "breaks",
      header: "Breaks",
      cell: (r) =>
        r.breaks.length === 0 ? (
          <span className="text-sm text-slate-400">No breaks</span>
        ) : (
          <span className="text-sm text-slate-700">{r.breaks.map((b) => b.name).join(", ")}</span>
        ),
    },
    {
      key: "used",
      header: "Used by",
      width: 0.9,
      cell: (r) => {
        const users = usedBy(r);
        return users.length === 0 ? (
          <span className="text-sm text-slate-400">No shift yet</span>
        ) : (
          <span className="text-sm text-slate-700" title={users.map((s) => s.name).join(", ")}>
            {users.length === 1 ? users[0].name : `${users.length} shifts`}
          </span>
        );
      },
    },
  ];

  return (
    <>
      <SectionPanel
        id="timetables-title"
        title="Timetables"
        actions={
          <SectionActions
            addLabel="Add timetable"
            onAdd={openAdd}
            canCreate={rights.canCreate}
            next={next}
            hasItems={timeTables.length > 0}
          />
        }
      >
        <AlignedTable
          icon={Sun}
          iconFor={(r) => (r.crossesMidnight ? { icon: Moon, tone: "violet" } : {})}
          columns={columns}
          data={timeTables}
          rowLabel={(r) => r.name}
          isLoading={isLoading}
          onEdit={rights.canUpdate ? openEdit : undefined}
          onDelete={askDelete}
          canDelete={() => rights.canDelete}
          showActions={rights.canUpdate || rights.canDelete}
          empty={
            <EmptyState
              icon={Clock}
              title="No timetable yet"
              description="Start here. Add the hours people work, for example General 09:00 to 18:00."
              action={
                rights.canCreate && (
                  <Button variant="primary" size="sm" onClick={openAdd} className="gap-1.5">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add timetable
                  </Button>
                )
              }
            />
          }
        />
      </SectionPanel>

      <TimeTableDialog open={dialogOpen} onOpenChange={setDialogOpen} editing={editing} breaks={breaks} onSaved={onChanged} />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete timetable?"
        description={
          <>
            <strong className="text-slate-800">{deleting?.name}</strong> is not used by any shift. Its breaks stay in the break list.
          </>
        }
        confirmLabel="Delete timetable"
        onConfirm={confirmDelete}
        isLoading={isDeleting}
      />
    </>
  );
};
