import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import type { LeaveAdjustmentInput, LeavePolicy } from "@biometric/shared";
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

/** Saving allowances and adding adjustments; both refresh every balance shown. */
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

  return { savePolicies, adjust };
}
