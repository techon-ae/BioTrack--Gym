import React, { useEffect, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { FormDialog, FormField, FormSection, Input, Select, toast } from "@biometric/ui";
import { shiftsApi, type AssignmentItem, type ShiftItem } from "../services/shifts.service";
import { localToday } from "@/lib/local-date";
import { clock12 } from "./shared";

const isoToday = localToday;
export const addDaysIso = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

interface DialogProps {
  assignment: AssignmentItem | null;
  onClose: () => void;
  onDone: () => void;
}

/**
 * Moves a target to another shift from a date. The current assignment ends the day before and
 * stays on record, so past days keep the shift they were worked under.
 */
export const ChangeShiftDialog: React.FC<DialogProps & { shifts: ShiftItem[] }> = ({
  assignment,
  shifts,
  onClose,
  onDone,
}) => {
  const [shiftId, setShiftId] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(isoToday());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (assignment) {
      setShiftId("");
      setEffectiveDate(isoToday());
    }
  }, [assignment]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignment) return;
    setSaving(true);
    try {
      const res = await shiftsApi.changeAssignment({
        assignmentId: assignment.id,
        shiftId,
        effectiveDate,
      });
      toast.success(res.message);
      onDone();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err, "Could not change the shift."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDialog
      open={!!assignment}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title="Change shift"
      description={
        <>
          <strong className="text-slate-800">{assignment?.targetName}</strong> currently works{" "}
          <strong className="text-slate-800">{assignment?.shiftName}</strong> (since {assignment?.startDate}). The current shift ends the day before the new
          one starts and stays on record, so past days keep the shift they were worked under.
        </>
      }
      onSubmit={submit}
      submitLabel="Change shift"
      isLoading={saving}
    >
      <FormSection columns={1}>
      <FormField label="New shift" htmlFor="change-shift" required>
        <Select id="change-shift" value={shiftId} onChange={(e) => setShiftId(e.target.value)} required>
          <option value="">Choose a shift</option>
          {shifts
            .filter((s) => s.id !== assignment?.shiftId)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({clock12(s.startTime)} to {clock12(s.endTime)})
              </option>
            ))}
        </Select>
      </FormField>
      <FormField
        label="First day of the new shift"
        htmlFor="change-date"
        required
        hint="Today or later. Days that are over are locked for payroll."
      >
        <Input
          id="change-date"
          type="date"
          value={effectiveDate}
          min={isoToday()}
          onChange={(e) => setEffectiveDate(e.target.value)}
          required
        />
      </FormField>
      </FormSection>
    </FormDialog>
  );
};

/** Sets the last day an assignment applies. It is never deleted, so its past stays on record. */
export const EndAssignmentDialog: React.FC<DialogProps> = ({ assignment, onClose, onDone }) => {
  const yesterday = addDaysIso(isoToday(), -1);
  const [endDate, setEndDate] = useState(yesterday);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (assignment) setEndDate(assignment.endDate ?? yesterday);
  }, [assignment, yesterday]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignment) return;
    setSaving(true);
    try {
      const res = await shiftsApi.endAssignment(assignment.id, endDate || null);
      toast.success(res.message);
      onDone();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err, "Could not end the assignment."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDialog
      open={!!assignment}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title="End assignment"
      description={
        <>
          <strong className="text-slate-800">{assignment?.shiftName}</strong> for <strong className="text-slate-800">{assignment?.targetName}</strong> has
          been in effect since {assignment?.startDate}. It is kept for payroll history, so it is ended rather than deleted.
        </>
      }
      onSubmit={submit}
      submitLabel="End assignment"
      submitVariant="danger"
      isLoading={saving}
    >
      <FormSection columns={1}>
      <FormField
        label="Last day of this shift"
        htmlFor="end-date"
        required
        hint={`Choose ${yesterday} (yesterday) to stop it from today. Earlier days are locked.`}
      >
        <Input id="end-date" type="date" value={endDate} min={yesterday} onChange={(e) => setEndDate(e.target.value)} required />
      </FormField>
      </FormSection>
    </FormDialog>
  );
};
