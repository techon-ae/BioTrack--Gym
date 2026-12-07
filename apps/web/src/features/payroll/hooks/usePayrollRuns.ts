import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { payrollApi, type PayrollRunParams } from "../services/payroll.service";

const KEY = ["payroll", "runs"] as const;

export const usePayrollRuns = () => useQuery({ queryKey: KEY, queryFn: payrollApi.runs });

export const usePayrollRun = (id: string, params: PayrollRunParams) =>
  useQuery({ queryKey: [...KEY, id, params], queryFn: () => payrollApi.run(id, params), placeholderData: keepPreviousData });

export function usePayrollRunMutations() {
  const queryClient = useQueryClient();
  const done = (message: string) => () => {
    queryClient.invalidateQueries({ queryKey: KEY });
    toast.success(message);
  };
  // A refusal often means the month changed under us, so the figures are read again too.
  const failed = (fallback: string) => (err: unknown) => {
    queryClient.invalidateQueries({ queryKey: KEY });
    toast.error(errorMessage(err, fallback));
  };

  const calculate = useMutation({
    mutationFn: (month: string) => payrollApi.calculateRun(month),
    onSuccess: done("Payroll calculated."),
    onError: failed("Could not calculate the payroll."),
  });
  const finalise = useMutation({
    mutationFn: (v: { id: string; calculatedAt: string }) => payrollApi.finaliseRun(v.id, v.calculatedAt),
    onSuccess: done("Month finalised."),
    onError: failed("Could not finalise the month."),
  });
  const reopen = useMutation({
    mutationFn: (id: string) => payrollApi.reopenRun(id),
    onSuccess: done("Month reopened as a draft."),
    onError: failed("Could not reopen the month."),
  });
  const remove = useMutation({
    mutationFn: (id: string) => payrollApi.removeRun(id),
    onSuccess: done("Draft removed."),
    onError: failed("Could not remove the draft."),
  });

  return { calculate, finalise, reopen, remove };
}
