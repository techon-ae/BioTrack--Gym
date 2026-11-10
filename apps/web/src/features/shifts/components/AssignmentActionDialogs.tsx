import React, { useEffect, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Button,
  toast,
} from "@biometric/ui";
import { shiftsApi, type AssignmentItem, type ShiftItem } from "../services/shifts.service";
import { FieldLabel, selectClass } from "./shared";

const isoToday = () => new Date().toISOString().slice(0, 10);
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
      toast.error(errorMessage(err, "Failed to change shift."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!assignment} onOpenChange={(o) => !o && onClose()}>
      <DialogContent dark={false} className="max-w-md">
        <DialogHeader>
          <DialogTitle>Change shift</DialogTitle>
          <DialogDescription>
            <strong className="text-slate-800">{assignment?.targetName}</strong> currently works{" "}
            <strong className="text-slate-800">{assignment?.shiftName}</strong> (since{" "}
            {assignment?.startDate}). The current shift ends the day before the new one starts and
            stays on record, so past days keep the shift they were worked under.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4 pt-2">
          <div>
            <FieldLabel>New shift *</FieldLabel>
            <select
              className={selectClass}
              value={shiftId}
              onChange={(e) => setShiftId(e.target.value)}
              required
            >
              <option value="">Select shift...</option>
              {shifts
                .filter((s) => s.id !== assignment?.shiftId)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.startTime}-{s.endTime})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <FieldLabel>First day of the new shift *</FieldLabel>
            <input
              type="date"
              className={selectClass}
              value={effectiveDate}
              min={isoToday()}
              onChange={(e) => setEffectiveDate(e.target.value)}
              required
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Today or later. Days that are over are locked for payroll and cannot be changed.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="outline" size="sm" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" disabled={saving}>
              {saving ? "Saving..." : "Change Shift"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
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
      toast.error(errorMessage(err, "Failed to end assignment."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!assignment} onOpenChange={(o) => !o && onClose()}>
      <DialogContent dark={false} className="max-w-md">
        <DialogHeader>
          <DialogTitle>End assignment</DialogTitle>
          <DialogDescription>
            <strong className="text-slate-800">{assignment?.shiftName}</strong> for{" "}
            <strong className="text-slate-800">{assignment?.targetName}</strong> has been in effect
            since {assignment?.startDate}. It is kept for payroll history, so it is ended rather than
            deleted.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4 pt-2">
          <div>
            <FieldLabel>Last day of this shift *</FieldLabel>
            <input
              type="date"
              className={selectClass}
              value={endDate}
              min={yesterday}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Choose {yesterday} (yesterday) to stop it from today. Earlier days are locked.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="outline" size="sm" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" type="submit" disabled={saving}>
              {saving ? "Saving..." : "End Assignment"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
