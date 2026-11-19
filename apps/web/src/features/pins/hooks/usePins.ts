import { useEffect, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { pinsApi, type PinFilters } from "../services/pins.service";

export const pinKeys = {
  all: ["pins"] as const,
  list: (f: PinFilters) => ["pins", "list", f] as const,
  unknown: ["pins", "unknown"] as const,
  machines: ["pins", "machines"] as const,
  suggest: ["pins", "suggest"] as const,
  check: (pin: string, employeeId?: string, branchId?: string) => ["pins", "check", pin, employeeId, branchId] as const,
};

/** `value` once it has stopped changing for `ms`. */
export function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/** People and their PINs. Refreshes quickly while machines are still catching up. */
export function usePinList(filters: PinFilters, enabled = true) {
  return useQuery({
    queryKey: pinKeys.list(filters),
    queryFn: () => pinsApi.list(filters),
    enabled,
    placeholderData: keepPreviousData,
    refetchInterval: (q) => ((q.state.data?.summary.waiting ?? 0) > 0 ? 5_000 : 60_000),
  });
}

export function useUnknownPins(enabled: boolean) {
  return useQuery({ queryKey: pinKeys.unknown, queryFn: pinsApi.unknown, enabled, refetchInterval: 60_000 });
}

export function useMachines(enabled: boolean) {
  return useQuery({
    queryKey: pinKeys.machines,
    queryFn: pinsApi.machines,
    enabled,
    refetchInterval: (q) =>
      (q.state.data ?? []).some((m) => m.counts.PENDING + m.counts.SENT > 0) ? 5_000 : 60_000,
  });
}

export function useSuggestedPin(enabled: boolean) {
  return useQuery({ queryKey: pinKeys.suggest, queryFn: pinsApi.suggest, enabled, staleTime: 0 });
}

/** Live check of a typed PIN (format, who has it, machines that cannot take it), debounced. */
export function usePinCheck(pin: string, opts: { employeeId?: string; branchId?: string; enabled: boolean }) {
  const value = useDebounced(pin.trim());
  const query = useQuery({
    queryKey: pinKeys.check(value, opts.employeeId, opts.branchId),
    queryFn: () => pinsApi.check(value, { employeeId: opts.employeeId, branchId: opts.branchId }),
    enabled: opts.enabled && value.length > 0,
    staleTime: 10_000,
  });
  return { ...query, settled: value === pin.trim() && !query.isFetching };
}

export function usePinMutations() {
  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: pinKeys.all });
    queryClient.invalidateQueries({ queryKey: ["employees"] });
    queryClient.invalidateQueries({ queryKey: ["attendance"] });
  };
  const onError = (fallback: string) => (err: unknown) => toast.error(errorMessage(err, fallback));
  const onSaved = (res: { message: string }) => {
    refresh();
    toast.success(res.message);
  };

  const change = useMutation({
    mutationFn: ({ employeeId, pin }: { employeeId: string; pin: string }) => pinsApi.change(employeeId, pin),
    onSuccess: onSaved,
    onError: onError("Could not change the User ID."),
  });
  const assign = useMutation({
    mutationFn: ({ employeeId, pin }: { employeeId: string; pin: string }) => pinsApi.assign(pin, employeeId),
    onSuccess: onSaved,
    onError: onError("Could not give this User ID to the employee."),
  });
  const setSync = useMutation({
    mutationFn: ({ deviceId, on }: { deviceId: string; on: boolean }) => pinsApi.setSync(deviceId, on),
    onSuccess: onSaved,
    onError: onError("Could not change this machine."),
  });
  const resend = useMutation({
    mutationFn: (deviceId: string) => pinsApi.resend(deviceId),
    onSuccess: onSaved,
    onError: onError("Could not send everyone again."),
  });
  return { change, assign, setSync, resend };
}
