import React, { useState } from "react";
import { CalendarClock, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, ConfirmDialog, EmptyState, FormDialog, RowMenu, Skeleton, StatusBadge, Switch, formatInstantDateTime, toast } from "@biometric/ui";
import { reportDefinition, type ReportKind } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { schedulesApi, schedulesKey, useSchedules, type ScheduleItem } from "../../services/schedules.service";
import type { SchedulePreset } from "../../lib/schedule-form";
import { ScheduleFormDialog } from "./ScheduleFormDialog";
import { tr } from "@/i18n";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const whenText = (s: ScheduleItem) => {
  if (s.frequency === "WEEKLY") return tr("Every {day} at {time}", { day: tr(WEEKDAYS[s.weekday ?? 0]), time: s.sendTime });
  if (s.frequency === "MONTHLY") return tr("Day {day} of each month at {time}", { day: s.monthDay, time: s.sendTime });
  return tr("Every day at {time}", { time: s.sendTime });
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
    onError: failed(tr("The report was not sent.")),
  });
  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => schedulesApi.setActive(id, isActive),
    onSuccess: () => void refresh(),
    onError: failed(tr("Could not change the schedule.")),
  });
  const remove = useMutation({
    mutationFn: schedulesApi.remove,
    onSuccess: (res) => {
      toast.success(res.message);
      setDeleting(null);
      void refresh();
    },
    onError: failed(tr("Could not delete the schedule.")),
  });

  const openForm = (item: ScheduleItem | null) => {
    setEditing(item);
    setFormOpen(true);
  };

  return (
    <>
      <Button type="button" variant="outline" className="shrink-0 gap-2" onClick={() => (preset ? openForm(null) : setListOpen(true))}>
        <CalendarClock className="h-4 w-4" aria-hidden="true" />
        {preset ? tr("Schedule") : tr("Scheduled reports")}
      </Button>

      <FormDialog
        open={listOpen}
        onOpenChange={setListOpen}
        size="xl"
        title={tr("Scheduled reports")}
        description={tr("Reports sent by themselves by email, FTP or SFTP.")}
      >
        <div className="space-y-3">
          <Button type="button" variant="primary" size="sm" className="gap-1.5" onClick={() => openForm(null)}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {tr("New schedule")}
          </Button>
          {schedules.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : schedules.isError ? (
            <p role="alert" className="text-sm text-rose-700">
              {errorMessage(schedules.error, tr("Could not load the schedules."))}
            </p>
          ) : (schedules.data?.items.length ?? 0) === 0 ? (
            <EmptyState icon={CalendarClock} title={tr("Nothing is scheduled")} description={tr("Add a schedule to send a report every day, week or month.")} />
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {schedules.data!.items.map((s) => (
                <li key={s.id} className="flex items-start gap-3 p-3">
                  <Switch
                    checked={s.isActive}
                    disabled={toggle.isPending}
                    aria-label={tr("{name} is on", { name: s.name })}
                    onCheckedChange={(isActive) => toggle.mutate({ id: s.id, isActive })}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink">{s.name}</p>
                    <p className="text-xs text-ink-2">
                      {tr(reportDefinition(s.reportKind as ReportKind)?.label ?? s.reportKind)} ({s.format.toUpperCase()}). {whenText(s)}.
                    </p>
                    <p className="truncate text-xs text-ink-3">{tr("To {v}", { v: whereText(s) })}</p>
                    {s.lastStatus && (
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-2">
                        <StatusBadge status={s.lastStatus} />
                        {s.lastRunAt && formatInstantDateTime(s.lastRunAt)}
                      </p>
                    )}
                    {s.lastError && <p className="mt-1 break-words text-xs text-rose-700">{s.lastError}</p>}
                  </div>
                  <RowMenu
                    label={tr("Actions for {name}", { name: s.name })}
                    items={[
                      { label: tr("Send now"), icon: Send, onSelect: () => send.mutate(s.id) },
                      { label: tr("Change"), icon: Pencil, onSelect: () => openForm(s) },
                      { label: tr("Delete"), icon: Trash2, tone: "danger", separated: true, onSelect: () => setDeleting(s) },
                    ]}
                  />
                </li>
              ))}
            </ul>
          )}
          {send.isPending && <p className="text-xs text-ink-2" role="status">{tr("Sending...")}</p>}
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
        title={tr("Delete this schedule?")}
        description={tr("\"{v}\" will no longer be sent.", { v: deleting?.name ?? "" })}
        confirmLabel={tr("Delete")}
        variant="danger"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </>
  );
};
