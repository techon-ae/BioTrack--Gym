import React, { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, FormField, Select, toast } from "@biometric/ui";
import { MAX_LOCK_DAY } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { attendanceApi } from "../services/attendance.service";

const DAYS = Array.from({ length: MAX_LOCK_DAY }, (_, i) => i + 1);

/**
 * Attendance lock (company admin): from the chosen day of each month, the month before is closed.
 * Closed days are never worked out again, and requests touching them cannot be added, approved or revoked.
 */
export const AttendanceLockCard: React.FC = () => {
  const queryClient = useQueryClient();
  const lock = useQuery({ queryKey: ["attendance", "lock"], queryFn: attendanceApi.lock });
  const [value, setValue] = useState("");
  useEffect(() => {
    if (lock.data) setValue(lock.data.lockDay === null ? "" : String(lock.data.lockDay));
  }, [lock.data]);

  const save = useMutation({
    mutationFn: (day: number | null) => attendanceApi.setLock(day),
    onSuccess: (data) => {
      queryClient.setQueryData(["attendance", "lock"], data);
      toast.success(data.lockDay === null ? "Attendance lock turned off." : "Attendance lock saved.");
    },
    onError: (err) => toast.error(errorMessage(err, "Could not save the lock.")),
  });

  const current = lock.data?.lockDay === null || lock.data === undefined ? "" : String(lock.data.lockDay);
  return (
    <Card className="mt-6 max-w-2xl space-y-4 border border-slate-200 bg-white p-6">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600" aria-hidden="true">
          <Lock className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-slate-900">Attendance lock</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            From this day of each month, last month is closed for payroll. Closed days are not recalculated, and leave, missed punches,
            overtime and training that touch them cannot be added, approved or revoked.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <FormField
          label="Close last month from day"
          htmlFor="lock-day"
          hint={lock.data?.lockedBefore ? `Today, days before ${lock.data.lockedBefore} are locked.` : "Nothing is locked."}
        >
          <Select id="lock-day" value={value} onChange={(e) => setValue(e.target.value)} disabled={lock.isLoading}>
            <option value="">Off</option>
            {DAYS.map((d) => (
              <option key={d} value={d}>
                Day {d}
              </option>
            ))}
          </Select>
        </FormField>
        <Button size="sm" disabled={value === current || save.isPending} onClick={() => save.mutate(value === "" ? null : Number(value))}>
          {save.isPending ? "Saving..." : "Save"}
        </Button>
      </div>
    </Card>
  );
};
