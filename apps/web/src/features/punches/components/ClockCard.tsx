import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, LogIn, LogOut, MapPin, cn } from "@biometric/ui";
import { ApiError } from "@/lib/api-client";
import { errorMessage } from "@/lib/error-message";
import { punchesApi, type ClockState } from "../services/punches.service";

/** The phone's position, or null when it cannot or will not share it. */
function currentPosition(): Promise<GeolocationPosition | null> {
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    })
  );
}

const hhmm = (iso: string, timeZone?: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });

/**
 * Clock in / clock out from the app. Shown only when the person's rules allow it. The server
 * records its own time and checks the place; a refusal says what to do.
 */
export const ClockCard: React.FC = () => {
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<string | null>(null);
  const status = useQuery({ queryKey: ["punches", "clock"], queryFn: punchesApi.clockStatus, refetchInterval: 60_000 });

  const punch = useMutation({
    mutationFn: async (state: ClockState) => {
      const pos = await currentPosition();
      if (!pos && status.data?.mode === "BRANCH_AREA") {
        throw new Error("Allow location access for this site in your browser, then try again.");
      }
      return punchesApi.clock({
        state,
        ...(pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracyM: pos.coords.accuracy } : {}),
      });
    },
    onMutate: () => setProblem(null),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["punches"] });
      queryClient.invalidateQueries({ queryKey: ["attendance"] });
    },
    onError: (err) =>
      setProblem(err instanceof ApiError || err instanceof Error ? err.message : errorMessage(err, "Could not punch.")),
  });

  const s = status.data;
  if (!s || s.mode === "OFF") return null;

  const next = s.next;
  const last = s.lastPunch;
  const where =
    s.mode === "ANYWHERE"
      ? "You can punch from anywhere. Your location is saved with the punch."
      : s.areaReady
        ? `Punch within ${s.radiusM} m of ${s.branchName}.`
        : `${s.branchName} has no punching area yet. Ask HR to set it.`;

  return (
    <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-900">
          {last
            ? `${last.state === "CHECK_IN" ? "Clocked in" : last.state === "CHECK_OUT" ? "Clocked out" : "Last punch"} at ${hhmm(last.at, s.timeZone)}`
            : "Not clocked in today"}
        </p>
        <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-500">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {where}
        </p>
        {problem && (
          <p role="alert" className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {problem}
          </p>
        )}
        {punch.isSuccess && !problem && (
          <p role="status" className="mt-2 text-sm font-medium text-emerald-700">
            {punch.data.message} {hhmm(punch.data.punchedAt, s.timeZone)}
            {punch.data.distanceM !== null ? `, ${punch.data.distanceM} m from the office.` : "."}
          </p>
        )}
      </div>
      <Button
        size="lg"
        onClick={() => punch.mutate(next)}
        isLoading={punch.isPending}
        disabled={s.mode === "BRANCH_AREA" && !s.areaReady}
        className={cn("min-w-40 gap-2 self-stretch sm:self-auto", next === "CHECK_OUT" && "bg-slate-800 hover:bg-slate-900")}
      >
        {next === "CHECK_IN" ? <LogIn className="h-5 w-5" aria-hidden="true" /> : <LogOut className="h-5 w-5" aria-hidden="true" />}
        {next === "CHECK_IN" ? "Clock in" : "Clock out"}
      </Button>
    </Card>
  );
};
