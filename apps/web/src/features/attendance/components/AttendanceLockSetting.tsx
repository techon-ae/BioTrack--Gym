import React, { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Select, toast } from "@biometric/ui";
import { MAX_LOCK_DAY } from "@biometric/shared";
import { SettingRow } from "@/components/SettingRow";
import { errorMessage } from "@/lib/error-message";
import { attendanceApi } from "../services/attendance.service";

const DAYS = Array.from({ length: MAX_LOCK_DAY }, (_, i) => i + 1);

/**
 * Attendance lock (company admin): from the chosen day of each month, the month before is closed.
 * Closed days are never worked out again, and requests touching them cannot be added, approved or revoked.
 */
export const AttendanceLockSetting: React.FC = () => {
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
    <SettingRow
      icon={Lock}
      title="Close last month"
      controlId="lock-day"
      description={
        <>
          From this day each month, last month cannot be recalculated, and requests touching it cannot be changed.
          {lock.data?.lockedBefore && <span className="block font-medium">Days before {lock.data.lockedBefore} are locked now.</span>}
        </>
      }
      control={
        <>
          <div className="w-32">
            <Select id="lock-day" value={value} onChange={(e) => setValue(e.target.value)} disabled={lock.isLoading}>
              <option value="">Off</option>
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  Day {d}
                </option>
              ))}
            </Select>
          </div>
          {/* Closing a month affects payroll, so it is saved on purpose, not on picking. */}
          {value !== current && (
            <Button size="sm" disabled={save.isPending} onClick={() => save.mutate(value === "" ? null : Number(value))}>
              {save.isPending ? "Saving..." : "Save"}
            </Button>
          )}
        </>
      }
    />
  );
};
