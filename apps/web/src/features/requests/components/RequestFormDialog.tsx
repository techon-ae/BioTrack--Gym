import React, { useEffect, useState } from "react";
import { Combobox, FormDialog, FormField, FormSection, Input, MultiDropdown, Select, Switch, DatePicker } from "@biometric/ui";
import {
  isWholeDayRequest,
  leaveTypeLabel,
  MANUAL_PUNCH_STATES,
  REQUEST_TYPE_LABEL,
  validateRequest,
  type AssistantDraft,
  type LeaveType,
  type PunchState,
  type RequestType,
} from "@biometric/shared";
import { useRequestEmployeeSearch, useShiftOptions } from "../hooks/useRequests";
import { useLeaveTypes } from "../../leave/hooks/useLeave";
import type { RequestPayload } from "../services/requests.service";
import { PUNCH_STATE_LABEL } from "../lib/format";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const emptyForm = () => ({
  employeeId: "",
  employeeLabel: "",
  punchTime: "",
  punchState: "CHECK_OUT" as PunchState,
  startDate: today(),
  endDate: today(),
  leaveType: "" as LeaveType | "",
  shiftId: "",
  startAt: "",
  endAt: "",
  reason: "",
  autoApprove: false,
});

const INTRO: Record<RequestType, string> = {
  MANUAL_LOG: "A punch the device missed. Once approved it is added to the punch log as a manual punch.",
  LEAVE: "Whole days off. Choose the first and the last day.",
  OVERTIME: "Extra time worked outside the shift.",
  TRAINING: "Time spent on a course or training.",
  SHIFT_CHANGE: "Work another shift for some days. Once approved it replaces the usual shift on those days only.",
};

/** Values to start the form with, e.g. the person and time from the day check. */
export type RequestPreset = Partial<Omit<ReturnType<typeof emptyForm>, "autoApprove">>;

/** The assistant's draft as starting values; what it left out keeps the form's own. */
export const presetFrom = ({ type: _type, ...fields }: AssistantDraft): RequestPreset =>
  Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null && value !== undefined)) as RequestPreset;

interface RequestFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  type: RequestType;
  /** Adding for oneself: no employee picker, no auto approve. */
  mine: boolean;
  canAutoApprove: boolean;
  isSaving: boolean;
  onSubmit: (payload: RequestPayload) => void;
  preset?: RequestPreset;
  /**
   * "Add punch" for HR: always approved straight away (no switch), and a reason is required
   * so the punch log says why it was added by hand.
   */
  forceApprove?: boolean;
  /** Several people at once, one request each. */
  onSubmitMany?: (payloads: RequestPayload[]) => void;
}

export const RequestFormDialog: React.FC<RequestFormDialogProps> = ({
  open,
  onOpenChange,
  type,
  mine,
  canAutoApprove,
  isSaving,
  onSubmit,
  preset,
  forceApprove = false,
  onSubmitMany,
}) => {
  const multi = !mine && Boolean(onSubmitMany);
  const [picked, setPicked] = useState<string[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [touched, setTouched] = useState(false);
  const leaveTypes = useLeaveTypes();
  // Several people: load everyone in reach (the dropdown filters them as you type).
  const employees = useRequestEmployeeSearch(open && !mine, multi ? 1000 : undefined);
  const shiftOptions = useShiftOptions(open && type === "SHIFT_CHANGE");
  const set = (patch: Partial<ReturnType<typeof emptyForm>>) => setForm((f) => ({ ...f, ...patch }));

  // A preset kind is matched to this company's kinds; one it does not have is left for the person to choose.
  const kind = form.leaveType;
  const matched = kind ? (leaveTypes.active.find((t) => t.toLowerCase() === kind.toLowerCase()) ?? "") : "";
  useEffect(() => {
    if (open && kind !== matched) set({ leaveType: matched });
  }, [open, kind, matched]);

  useEffect(() => {
    if (open) {
      setForm({ ...emptyForm(), ...preset, autoApprove: forceApprove });
      setTouched(false);
      setPicked([]);
    }
    // The preset is read when the dialog opens; later changes to it are ignored on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, type, forceApprove]);

  const payload: RequestPayload = {
    type,
    employeeId: mine ? undefined : multi ? (picked[0] ?? "") : form.employeeId,
    reason: form.reason.trim() || null,
    ...(type === "MANUAL_LOG"
      ? { punchTime: form.punchTime, punchState: form.punchState }
      : type === "LEAVE"
        ? { startDate: form.startDate, endDate: form.endDate, leaveType: form.leaveType || null }
        : type === "SHIFT_CHANGE"
          ? { startDate: form.startDate, endDate: form.endDate, shiftId: form.shiftId || null }
          : { startAt: form.startAt, endAt: form.endAt }),
    ...(mine ? {} : { autoApprove: form.autoApprove }),
  };
  // Own requests are always for the signed-in employee, so the employee check is skipped.
  const errors = validateRequest({ ...payload, employeeId: mine ? "self" : multi ? (picked[0] ?? "") : form.employeeId });
  if (forceApprove && !form.reason.trim()) errors.push("Say why the punch is added by hand.");
  if (type === "LEAVE" && !form.leaveType) errors.push("Choose the kind of leave.");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (errors.length > 0) return;
    if (multi && onSubmitMany) onSubmitMany(picked.map((id) => ({ ...payload, employeeId: id })));
    else onSubmit(payload);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={forceApprove ? "Add punch" : `${mine ? "Request" : "Add"} ${REQUEST_TYPE_LABEL[type].toLowerCase()}`}
      description={
        <>
          {forceApprove
            ? "For a punch the machine missed. It counts straight away as a manual punch, the log shows who added it, and it can be revoked from Requests."
            : INTRO[type]}{" "}
          Times are the employee's branch time.
        </>
      }
      onSubmit={submit}
      submitLabel={forceApprove ? "Add punch" : mine ? "Send for approval" : `${picked.length > 1 && multi ? `Add for ${picked.length}` : "Add"}${form.autoApprove ? " and approve" : ""}`}
      isLoading={isSaving}
    >
      <FormSection columns={1}>
      {multi && (
        <FormField label={`Employees (${picked.length} selected)`} htmlFor="req-employee" required>
          <div className="space-y-2">
            <MultiDropdown
              id="req-employee"
              placeholder="Choose people"
              aria-label="Employees getting this leave"
              value={picked}
              onChange={setPicked}
              options={employees.results}
            />
          </div>
        </FormField>
      )}
      {/* Opened for one person (the day check): who it is for is fixed. */}
      {!mine && !multi && preset?.employeeId && (
        <FormField label="Employee" htmlFor="req-employee-fixed">
          <Input id="req-employee-fixed" value={form.employeeLabel} readOnly className="bg-slate-50 text-ink-2" />
        </FormField>
      )}
      {!mine && !multi && !preset?.employeeId && (
        <FormField label="Employee" htmlFor="req-employee" required hint="Type a name or employee code.">
          <Combobox
            id="req-employee"
            options={employees.results}
            value={form.employeeId}
            selectedLabel={form.employeeLabel}
            onChange={(employeeId, option) => set({ employeeId, employeeLabel: option?.label ?? "" })}
            onSearchChange={employees.onSearchChange}
            isLoading={employees.isLoading}
            placeholder="Search employees..."
            emptyText="No employees you can add requests for."
          />
        </FormField>
      )}

      {type === "MANUAL_LOG" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Date and time of the punch" htmlFor="req-punch-time" required>
            <Input
              id="req-punch-time"
              type="datetime-local"
              value={form.punchTime}
              onChange={(e) => set({ punchTime: e.target.value })}
            />
          </FormField>
          <FormField label="Punch" htmlFor="req-punch-state" required>
            <Select
              id="req-punch-state"
              value={form.punchState}
              onChange={(e) => set({ punchState: e.target.value as PunchState })}
            >
              {MANUAL_PUNCH_STATES.map((s) => (
                <option key={s} value={s}>
                  {PUNCH_STATE_LABEL[s]}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
      )}

      {isWholeDayRequest(type) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {type === "SHIFT_CHANGE" && (
            <div className="sm:col-span-2">
              <FormField label="Shift to work" htmlFor="req-shift" required>
                <Select id="req-shift" value={form.shiftId} onChange={(e) => set({ shiftId: e.target.value })}>
                  <option value="">Choose a shift...</option>
                  {shiftOptions.data?.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
          )}
          {type === "LEAVE" && (
          <div className="sm:col-span-2">
            <FormField label="Leave type" htmlFor="req-leave-type" required>
              <Select id="req-leave-type" value={form.leaveType} onChange={(e) => set({ leaveType: e.target.value as LeaveType })}>
                <option value="">Choose the kind of leave...</option>
                {leaveTypes.active.map((t) => (
                  <option key={t} value={t}>
                    {leaveTypeLabel(t)}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          )}
          <FormField label="First day" htmlFor="req-start-date" required>
            <DatePicker
              id="req-start-date"
              min={type === "SHIFT_CHANGE" ? today() : undefined}
              value={form.startDate}
              onChange={(v) => {
                const startDate = v;
                set({ startDate, endDate: !form.endDate || form.endDate < startDate ? startDate : form.endDate });
              }}
            />
          </FormField>
          <FormField label="Last day" htmlFor="req-end-date" required hint="Same as the first day for one day.">
            <DatePicker
              id="req-end-date"
              min={form.startDate}
              value={form.endDate}
              onChange={(v) => set({ endDate: v })}
            />
          </FormField>
        </div>
      )}

      {(type === "OVERTIME" || type === "TRAINING") && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Starts" htmlFor="req-start-at" required>
            <Input
              id="req-start-at"
              type="datetime-local"
              value={form.startAt}
              onChange={(e) => set({ startAt: e.target.value })}
            />
          </FormField>
          <FormField label="Ends" htmlFor="req-end-at" required>
            <Input
              id="req-end-at"
              type="datetime-local"
              min={form.startAt || undefined}
              value={form.endAt}
              onChange={(e) => set({ endAt: e.target.value })}
            />
          </FormField>
        </div>
      )}

      <FormField
        label="Reason"
        htmlFor="req-reason"
        required={forceApprove}
        hint={forceApprove ? "Kept with the punch, up to 500 characters." : "Optional, up to 500 characters."}
      >
        <Input
          id="req-reason"
          value={form.reason}
          maxLength={500}
          placeholder={type === "MANUAL_LOG" ? "Forgot to punch out" : "Why is this needed?"}
          onChange={(e) => set({ reason: e.target.value })}
        />
      </FormField>

      {!mine && canAutoApprove && !forceApprove && (
        <div className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3">
          <div>
            <label htmlFor="req-auto" className="text-sm font-medium text-slate-900">
              Approve straight away
            </label>
            <p className="text-xs text-slate-500">Skips the pending step. The history still shows who approved it.</p>
          </div>
          <Switch id="req-auto" checked={form.autoApprove} onCheckedChange={(v) => set({ autoApprove: v })} />
        </div>
      )}

      {touched && errors.length > 0 && (
        <ul className="space-y-0.5 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      </FormSection>
    </FormDialog>
  );
};
