import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormDialog, FormField, Input, Select, TimePicker, toast } from "@biometric/ui";
import {
  REPORT_DEFINITIONS,
  REPORT_GROUPS,
  SCHEDULE_PERIODS,
  SCHEDULE_PERIOD_LABEL,
  needsMember,
  reportDefinition,
  type ReportKind,
} from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { organizationApi } from "../../../organization/services/organization.service";
import { organizationKeys } from "../../../organization/hooks/useOrganization";
import { useReportOptions } from "../../hooks/useReports";
import { formOf, newForm, toInput, type ScheduleForm, type SchedulePreset } from "../../lib/schedule-form";
import { schedulesApi, schedulesKey, type ScheduleItem } from "../../services/schedules.service";
import { ScheduleDestinationFields } from "./ScheduleDestinationFields";
import { tr } from "@/i18n";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Add a schedule, or change one. */
export const ScheduleFormDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: ScheduleItem | null;
  preset?: SchedulePreset;
  emailAvailable: boolean;
  timeZone: string;
}> = ({ open, onOpenChange, editing, preset, emailAvailable, timeZone }) => {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ScheduleForm>(() => newForm(preset));
  const change = (patch: Partial<ScheduleForm>) => setForm((f) => ({ ...f, ...patch }));
  const options = useReportOptions();
  const branches = useQuery({ queryKey: organizationKeys.branches, queryFn: () => organizationApi.getBranches(), enabled: open });

  // Each opening starts from the schedule being changed, or from the report on screen.
  useEffect(() => {
    if (open) setForm(editing ? formOf(editing) : newForm(preset));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing]);

  const save = useMutation({
    mutationFn: () => (editing ? schedulesApi.update(editing.id, toInput(form, editing)) : schedulesApi.create(toInput(form, null))),
    onSuccess: () => {
      toast.success(editing ? tr("Schedule saved.") : tr("Schedule added."));
      void queryClient.invalidateQueries({ queryKey: schedulesKey });
      onOpenChange(false);
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not save the schedule."))),
  });

  const definition = reportDefinition(form.reportKind as ReportKind);
  // The saved password goes only with the same server, port and user.
  const hasPassword = Boolean(
    editing?.hasPassword &&
      editing.destination === form.destination &&
      editing.host === form.host.trim() &&
      editing.username === form.username.trim() &&
      (!form.port || Number(form.port) === editing.port) &&
      editing.ftpSecure === form.ftpSecure
  );

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={editing ? tr("Change schedule") : tr("Schedule a report")}
      description={tr("Times are company time ({timeZone}). The file has the columns you chose on the report.", { timeZone })}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      submitLabel={editing ? tr("Save") : tr("Add schedule")}
      loadingLabel={tr("Saving...")}
      isLoading={save.isPending}
    >
      <div className="space-y-4">
        <Input id="schedule-name" label={tr("Name")} value={form.name} maxLength={80} onChange={(e) => change({ name: e.target.value })} placeholder={tr("Daily late list")} required />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Select id="schedule-report" label={tr("Report")} value={form.reportKind} onChange={(e) => change({ reportKind: e.target.value })}>
              {REPORT_DEFINITIONS.filter((d) => !needsMember(d)).map((d) => (
                <option key={d.kind} value={d.kind}>
                  {tr(REPORT_GROUPS.find((g) => g.key === d.group)?.label ?? "")}: {tr(d.label)}
                </option>
              ))}
            </Select>
          </div>
          <Select id="schedule-format" label={tr("File")} value={form.format} onChange={(e) => change({ format: e.target.value as ScheduleForm["format"] })}>
            <option value="pdf">{tr("PDF")}</option>
            <option value="xlsx">{tr("Excel")}</option>
            <option value="csv">{tr("CSV")}</option>
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Select id="schedule-frequency" label={tr("How often")} value={form.frequency} onChange={(e) => change({ frequency: e.target.value as ScheduleForm["frequency"] })}>
            <option value="DAILY">{tr("Every day")}</option>
            <option value="WEEKLY">{tr("Every week")}</option>
            <option value="MONTHLY">{tr("Every month")}</option>
          </Select>
          {form.frequency === "WEEKLY" && (
            <Select id="schedule-weekday" label={tr("Day")} value={String(form.weekday)} onChange={(e) => change({ weekday: Number(e.target.value) })}>
              {WEEKDAYS.map((day, i) => (
                <option key={day} value={i}>
                  {tr(day)}
                </option>
              ))}
            </Select>
          )}
          {form.frequency === "MONTHLY" && (
            <Input id="schedule-monthday" label={tr("Day of the month")} type="number" min={1} max={31} value={form.monthDay} onChange={(e) => change({ monthDay: e.target.value })} required />
          )}
          <FormField label={tr("Send at")} htmlFor="schedule-time">
            <TimePicker id="schedule-time" value={form.sendTime} onChange={(sendTime) => change({ sendTime })} />
          </FormField>
        </div>

        <Select id="schedule-period" label={tr("Dates in the report")} value={form.period} onChange={(e) => change({ period: e.target.value as ScheduleForm["period"] })}>
          {SCHEDULE_PERIODS.map((p) => (
            <option key={p} value={p}>
              {SCHEDULE_PERIOD_LABEL[p]}
            </option>
          ))}
        </Select>
        {definition?.period === "month" && (
          <p className="-mt-2 text-xs text-ink-2">{tr("This report always shows the whole month of the first date.")}</p>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(branches.data ?? []).length > 1 && (
            <Select id="schedule-branch" label={tr("Branch")} value={form.branchId} onChange={(e) => change({ branchId: e.target.value })}>
              <option value="">{tr("All branches")}</option>
              {(branches.data ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          )}
          <Select id="schedule-department" label={tr("Department")} value={form.departmentId} onChange={(e) => change({ departmentId: e.target.value })}>
            <option value="">{tr("All departments")}</option>
            {(options.data?.departments ?? []).map((d) => (
              <option key={d.value} value={d.value}>
                {tr(d.label)}
              </option>
            ))}
          </Select>
          <Select id="schedule-group" label={tr("Group")} value={form.groupId} onChange={(e) => change({ groupId: e.target.value })}>
            <option value="">{tr("All groups")}</option>
            {(options.data?.groups ?? []).map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </Select>
        </div>

        <ScheduleDestinationFields form={form} onChange={change} emailAvailable={emailAvailable} hasPassword={hasPassword} />
      </div>
    </FormDialog>
  );
};
