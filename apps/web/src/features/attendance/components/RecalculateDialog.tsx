import React, { useEffect, useState } from "react";
import {
  Button,
  Combobox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Select,
  ToggleGroup,
  ToggleGroupItem,
} from "@biometric/ui";
import { MAX_ATTENDANCE_RANGE_DAYS } from "@biometric/shared";
import {
  useAttendanceDepartments,
  useAttendanceEmployeeSearch,
  useAttendanceMutations,
} from "../hooks/useAttendance";
import type { RecalculatePayload } from "../services/attendance.service";
import { daysInRange, rangeProblem, shiftDays, today } from "../lib/dates";
import { RecalculateProgress } from "./RecalculateProgress";

interface RecalculateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Start from the range the page is showing. */
  initialRange: { from: string; to: string };
  /** The branch chosen in the header, if any. */
  branch: { id: string; name: string } | null;
}

type Who = "everyone" | "department" | "employee";
type Stage = { step: "form" } | { step: "confirm"; days: number } | { step: "running"; queued: number };

/** Above this many employee-days, ask before starting. */
const CONFIRM_ABOVE = 1_000;

/**
 * The admin repair tool: work a range of days out again. Days update by themselves after
 * normal changes, so this is for the rare cases the app cannot see (a fix made directly in
 * the database, a change to how days are calculated, a day that kept failing).
 */
export const RecalculateDialog: React.FC<RecalculateDialogProps> = ({ open, onOpenChange, initialRange, branch }) => {
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [who, setWho] = useState<Who>("everyone");
  const [employee, setEmployee] = useState<{ id: string; label: string }>({ id: "", label: "" });
  const [departmentId, setDepartmentId] = useState("");
  const [stage, setStage] = useState<Stage>({ step: "form" });
  const search = useAttendanceEmployeeSearch(open && who === "employee");
  const departments = useAttendanceDepartments(branch?.id ?? null);
  const { recalculate, estimate } = useAttendanceMutations();

  useEffect(() => {
    if (open) {
      setFrom(initialRange.from);
      setTo(initialRange.to);
      setStage({ step: "form" });
    }
  }, [open, initialRange.from, initialRange.to]);

  const max = today();
  const days = from && to ? daysInRange(from, to) : 0;
  const departmentName = departments.data?.find((d) => d.value === departmentId)?.label ?? "";
  const whoText =
    who === "employee"
      ? employee.label
      : who === "department"
        ? departmentName || "the department"
        : branch
          ? `everyone in ${branch.name}`
          : "everyone you can see";
  const problem =
    rangeProblem(from, to, MAX_ATTENDANCE_RANGE_DAYS) ??
    (to > max
      ? "Days in the future cannot be worked out yet."
      : who === "employee" && !employee.id
        ? "Pick an employee."
        : who === "department" && !departmentId
          ? "Pick a department."
          : null);

  const payload = (): RecalculatePayload => ({
    from,
    to,
    ...(who === "employee"
      ? { employeeId: employee.id }
      : who === "department"
        ? { departmentId }
        : branch
          ? { branchId: branch.id }
          : {}),
  });

  const start = () =>
    recalculate.mutate(payload(), {
      onSuccess: ({ queued }) => (queued > 0 ? setStage({ step: "running", queued }) : onOpenChange(false)),
    });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    // Count first: a large job asks before it starts.
    estimate.mutate(payload(), {
      onSuccess: ({ queued }) => (queued > CONFIRM_ABOVE ? setStage({ step: "confirm", days: queued }) : start()),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dark={false} className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Recalculate attendance</DialogTitle>
          <DialogDescription>
            Days update by themselves after punches, shifts, rules and requests change. Use this only for changes the app
            cannot see: a fix made directly in the database, a change to how days are calculated, or a day that kept failing.
          </DialogDescription>
        </DialogHeader>

        {stage.step === "running" ? (
          <RecalculateProgress queued={stage.queued} onClose={() => onOpenChange(false)} />
        ) : stage.step === "confirm" ? (
          <div className="space-y-4 pt-2">
            <p className="text-sm text-slate-700">
              This works out <span className="font-semibold">{stage.days.toLocaleString()} employee-days</span> for {whoText}.
              It runs in the background and can take a few minutes. Pages update by themselves as days finish.
            </p>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <Button variant="outline" size="sm" type="button" onClick={() => setStage({ step: "form" })}>
                Back
              </Button>
              <Button variant="primary" size="sm" type="button" onClick={start} isLoading={recalculate.isPending}>
                Recalculate {stage.days.toLocaleString()} days
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <FormField label="From" htmlFor="recalc-from" required>
                <Input id="recalc-from" type="date" value={from} max={max} onChange={(e) => setFrom(e.target.value)} />
              </FormField>
              <FormField label="To" htmlFor="recalc-to" required>
                <Input id="recalc-to" type="date" value={to} max={max} onChange={(e) => setTo(e.target.value)} />
              </FormField>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {[
                { label: "Yesterday", from: shiftDays(max, -1), to: shiftDays(max, -1) },
                { label: "Last 7 days", from: shiftDays(max, -6), to: max },
                { label: "Last 30 days", from: shiftDays(max, -29), to: max },
              ].map((p) => (
                <Button
                  key={p.label}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFrom(p.from);
                    setTo(p.to);
                  }}
                  className="h-7 px-2.5 text-xs"
                >
                  {p.label}
                </Button>
              ))}
            </div>

            <FormField label="Whose days">
              <ToggleGroup
                type="single"
                value={who}
                onValueChange={(v) => v && setWho(v as Who)}
                aria-label="Whose days"
                variant="segmented"
              >
                <ToggleGroupItem value="everyone">{branch ? `Everyone in ${branch.name}` : "Everyone I can see"}</ToggleGroupItem>
                <ToggleGroupItem value="department">One department</ToggleGroupItem>
                <ToggleGroupItem value="employee">One employee</ToggleGroupItem>
              </ToggleGroup>
            </FormField>

            {who === "department" && (
              <FormField label="Department" htmlFor="recalc-department" required>
                <Select id="recalc-department" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                  <option value="">Choose a department</option>
                  {(departments.data ?? []).map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </Select>
              </FormField>
            )}

            {who === "employee" && (
              <FormField label="Employee" htmlFor="recalc-employee" required>
                <Combobox
                  id="recalc-employee"
                  options={search.results}
                  value={employee.id}
                  selectedLabel={employee.label}
                  onChange={(id, option) => setEmployee({ id, label: option?.label ?? "" })}
                  onSearchChange={search.onSearchChange}
                  isLoading={search.isLoading}
                  placeholder="Search by name or code..."
                  emptyText="No one you can see matches."
                />
              </FormField>
            )}

            <p className="text-xs text-slate-500" aria-live="polite">
              {problem ??
                `${days} day${days === 1 ? "" : "s"} for ${whoText} will be worked out again in the background. Days older than the recalculation window (62 days by default) are skipped; open one in the day check to redo it.`}
            </p>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <Button variant="outline" size="sm" type="button" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                type="submit"
                disabled={!!problem}
                isLoading={estimate.isPending || recalculate.isPending}
              >
                Recalculate
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};
