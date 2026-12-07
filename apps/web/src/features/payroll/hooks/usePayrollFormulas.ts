import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { payrollApi, type FormulaInput } from "../services/payroll.service";

const KEY = ["payroll", "formulas"] as const;

export const usePayrollFormulas = () => useQuery({ queryKey: KEY, queryFn: payrollApi.formulas });

export function usePayrollFormulaMutations() {
  const queryClient = useQueryClient();
  const done = (message: string) => () => {
    queryClient.invalidateQueries({ queryKey: KEY });
    toast.success(message);
  };
  const failed = (fallback: string) => (err: unknown) => {
    toast.error(errorMessage(err, fallback));
  };

  const save = useMutation({
    mutationFn: (v: { id?: string; input: FormulaInput }) => payrollApi.saveFormula(v.id, v.input),
    onSuccess: done("Formula saved."),
    onError: failed("Could not save the formula."),
  });
  const remove = useMutation({
    mutationFn: (id: string) => payrollApi.removeFormula(id),
    onSuccess: done("Formula removed."),
    onError: failed("Could not remove the formula."),
  });

  return { save, remove };
}
