import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { LEAVE_TYPES, type LeaveAdjustmentInput, type LeavePolicy } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { leaveApi, type BalanceParams } from "../services/leave.service";

export const leaveKeys = {
  policies: ["leave", "policies"] as const,
  balances: (p: BalanceParams) => ["leave", "balances", p] as const,
  mine: (year: number) => ["leave", "mine", year] as const,
  adjustments: (employeeId: string, year: number) => ["leave", "adjustments", employeeId, year] as const,
};

export const useLeavePolicies = (enabled = true) => useQuery({ queryKey: leaveKeys.policies, queryFn: leaveApi.policies, enabled });

export const useLeaveBalances = (params: BalanceParams) =>
  useQuery({ queryKey: leaveKeys.balances(params), queryFn: () => leaveApi.balances(params), placeholderData: keepPreviousData });

export const useMyLeaveBalance = (year: number) => useQuery({ queryKey: leaveKeys.mine(year), queryFn: () => leaveApi.mine(year) });

export const useLeaveAdjustments = (employeeId: string | null, year: number) =>
  useQuery({
    queryKey: leaveKeys.adjustments(employeeId ?? "", year),
    queryFn: () => leaveApi.adjustments(employeeId as string, year),
    enabled: Boolean(employeeId),
  });

/**
 * Leave types: `active` can be picked for new leave or an allowance; `all` also holds switched-off
 * ones, for filtering old requests. `custom` is the company's own list.
 */
export function useLeaveTypes() {
  const query = useQuery({ queryKey: ["leave", "types"], queryFn: leaveApi.types, staleTime: 60_000 });
  const custom = query.data ?? [];
  return {
    custom,
    active: [...LEAVE_TYPES, ...custom.filter((t) => t.isActive).map((t) => t.name)],
    all: [...LEAVE_TYPES, ...custom.map((t) => t.name)],
  };
}

/** Saving allowances, leave types and adjustments; each refreshes every balance shown. */
export function useLeaveMutations() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["leave"] });

  const savePolicies = useMutation({
    mutationFn: (items: LeavePolicy[]) => leaveApi.savePolicies(items),
    onSuccess: () => {
      refresh();
      toast.success("Leave allowances saved.");
    },
    onError: (err) => toast.error(errorMessage(err, "Could not save the allowances.")),
  });

  const adjust = useMutation({
    mutationFn: (input: LeaveAdjustmentInput) => leaveApi.adjust(input),
    onSuccess: () => {
      refresh();
      toast.success("Leave balance adjusted.");
    },
    onError: (err) => toast.error(errorMessage(err, "Could not adjust the balance.")),
  });

  const createType = useMutation({
    mutationFn: (name: string) => leaveApi.createType(name),
    onSuccess: () => {
      refresh();
      toast.success("Leave type added.");
    },
    onError: (err) => toast.error(errorMessage(err, "Could not add the leave type.")),
  });

  const setTypeActive = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => leaveApi.setTypeActive(id, isActive),
    onSuccess: refresh,
    onError: (err) => toast.error(errorMessage(err, "Could not change the leave type.")),
  });

  return { savePolicies, adjust, createType, setTypeActive };
}
