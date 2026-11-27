import React, { useState } from "react";
import { CalendarClock, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, ConfirmDialog, EmptyState, FormDialog, RowMenu, Skeleton, StatusBadge, Switch, formatInstantDateTime, toast } from "@biometric/ui";
import { reportDefinition, type ReportKind } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { schedulesApi, schedulesKey, useSchedules, type ScheduleItem } from "../../services/schedules.service";
import type { SchedulePreset } from "../../lib/schedule-form";
import { ScheduleFormDialog } from "./ScheduleFormDialog";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const whenText = (s: ScheduleItem) => {
  if (s.frequency === "WEEKLY") return `Every ${WEEKDAYS[s.weekday ?? 0]} at ${s.sendTime}`;
  if (s.frequency === "MONTHLY") return `Day ${s.monthDay} of each month at ${s.sendTime}`;
  return `Every day at ${s.sendTime}`;
};
const whereText = (s: ScheduleItem) =>
  s.destination === "EMAIL" ? s.emails.join(", ") : `${s.destination} ${s.host}:${s.port}${s.directory ? ` ${s.directory}` : ""}`;

/**
 * Company admin: the list of reports sent by themselves. With a `preset` (a report is open) the button
 * adds a schedule for that report.
 */
export const ScheduledReportsButton: React.FC<{ preset?: SchedulePreset }> = ({ preset }) => {
  const queryClient = useQueryClient();
  const [listOpen, setListOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleItem | null>(null);
  const [deleting, setDeleting] = useState<ScheduleItem | null>(null);
  const schedules = useSchedules(listOpen || formOpen);
  const refresh = () => queryClient.invalidateQueries({ queryKey: schedulesKey });
  const failed = (fallback: string) => (err: unknown) => {
    toast.error(errorMessage(err, fallback));
    void refresh();
  };

  const send = useMutation({
    mutationFn: schedulesApi.sendNow,
    onSuccess: (res) => {
      toast.success(res.message);
      void refresh();
    },
    onError: failed("The report was not sent."),
  });
  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => schedulesApi.setActive(id, isActive),
    onSuccess: () => void refresh(),
    onError: failed("Could not change the schedule."),
  });
  const remove = useMutation({
    mutationFn: schedulesApi.remove,
    onSuccess: (res) => {
      toast.success(res.message);
      setDeleting(null);
      void refresh();
    },
    onError: failed("Could not delete the schedule."),
  });

  const openForm = (item: ScheduleItem | null) => {
    setEditing(item);
    setFormOpen(true);
  };

  return (
    <>
      <Button type="button" variant="outline" className="shrink-0 gap-2" onClick={() => (preset ? openForm(null) : setListOpen(true))}>
        <CalendarClock className="h-4 w-4" aria-hidden="true" />
        {preset ? "Schedule" : "Scheduled reports"}
      </Button>

      <FormDialog
        open={listOpen}
        onOpenChange={setListOpen}
        size="xl"
        title="Scheduled reports"
        description="Reports sent by themselves by email, FTP or SFTP."
      >
        <div className="space-y-3">
          <Button type="button" variant="primary" size="sm" className="gap-1.5" onClick={() => openForm(null)}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New schedule
          </Button>
          {schedules.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : schedules.isError ? (
            <p role="alert" className="text-sm text-rose-700">
              {errorMessage(schedules.error, "Could not load the schedules.")}
            </p>
          ) : (schedules.data?.items.length ?? 0) === 0 ? (
            <EmptyState icon={CalendarClock} title="Nothing is scheduled" description="Add a schedule to send a report every day, week or month." />
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {schedules.data!.items.map((s) => (
                <li key={s.id} className="flex items-start gap-3 p-3">
                  <Switch
                    checked={s.isActive}
                    disabled={toggle.isPending}
                    aria-label={`${s.name} is on`}
                    onCheckedChange={(isActive) => toggle.mutate({ id: s.id, isActive })}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink">{s.name}</p>
                    <p className="text-xs text-ink-2">
                      {reportDefinition(s.reportKind as ReportKind)?.label ?? s.reportKind} ({s.format.toUpperCase()}). {whenText(s)}.
                    </p>
                    <p className="truncate text-xs text-ink-3">To {whereText(s)}</p>
                    {s.lastStatus && (
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-2">
                        <StatusBadge status={s.lastStatus} />
                        {s.lastRunAt && formatInstantDateTime(s.lastRunAt)}
                      </p>
                    )}
                    {s.lastError && <p className="mt-1 break-words text-xs text-rose-700">{s.lastError}</p>}
                  </div>
                  <RowMenu
                    label={`Actions for ${s.name}`}
                    items={[
                      { label: "Send now", icon: Send, onSelect: () => send.mutate(s.id) },
                      { label: "Change", icon: Pencil, onSelect: () => openForm(s) },
                      { label: "Delete", icon: Trash2, tone: "danger", separated: true, onSelect: () => setDeleting(s) },
                    ]}
                  />
                </li>
              ))}
            </ul>
          )}
          {send.isPending && <p className="text-xs text-ink-2" role="status">Sending...</p>}
        </div>
      </FormDialog>

      <ScheduleFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        preset={preset}
        emailAvailable={schedules.data?.emailAvailable ?? true}
        timeZone={schedules.data?.timeZone ?? "company"}
      />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this schedule?"
        description={`"${deleting?.name ?? ""}" will no longer be sent.`}
        confirmLabel="Delete"
        variant="danger"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </>
  );
};
