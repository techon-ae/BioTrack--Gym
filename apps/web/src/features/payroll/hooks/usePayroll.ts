import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { payrollApi, type PaymentInput, type PayrollListParams } from "../services/payroll.service";

export const usePayrollEmployees = (params: PayrollListParams) =>
  useQuery({ queryKey: ["payroll", "list", params], queryFn: () => payrollApi.employees(params), placeholderData: keepPreviousData });

/** One person's salaries and bank details: not kept once the dialog closes. */
export const useEmployeePayroll = (employeeId: string | null) =>
  useQuery({
    queryKey: ["payroll", "employee", employeeId],
    queryFn: () => payrollApi.employee(employeeId as string),
    enabled: Boolean(employeeId),
    gcTime: 0,
  });

export const usePayrollEmployeeOptions = (enabled: boolean) =>
  useQuery({ queryKey: ["payroll", "options"], queryFn: payrollApi.employeeOptions, enabled });

export function usePayrollMutations() {
  const queryClient = useQueryClient();
  const done = (message: string) => () => {
    queryClient.invalidateQueries({ queryKey: ["payroll"] });
    toast.success(message);
  };
  const failed = (fallback: string) => (err: unknown) => {
    toast.error(errorMessage(err, fallback));
  };

  const addSalary = useMutation({
    mutationFn: (v: { employeeId: string; amount: string; effectiveFrom: string }) =>
      payrollApi.addSalary(v.employeeId, { amount: v.amount, effectiveFrom: v.effectiveFrom }),
    onSuccess: done("Salary added."),
    onError: failed("Could not add the salary."),
  });
  const removeSalary = useMutation({
    mutationFn: (salaryId: string) => payrollApi.removeSalary(salaryId),
    onSuccess: done("Salary removed."),
    onError: failed("Could not remove the salary."),
  });
  const savePayment = useMutation({
    mutationFn: (v: { employeeId: string; input: PaymentInput }) => payrollApi.savePayment(v.employeeId, v.input),
    onSuccess: done("Payment details saved."),
    onError: failed("Could not save the payment details."),
  });
  const saveCurrency = useMutation({
    mutationFn: (currency: string) => payrollApi.saveCurrency(currency),
    onSuccess: done("Payroll currency saved."),
    onError: failed("Could not save the currency."),
  });

  const saveStructure = useMutation({
    mutationFn: (v: { employeeIds: string[]; formulaIds: string[] }) => payrollApi.saveStructure(v.employeeIds, v.formulaIds),
    onSuccess: done("Formulas saved."),
    onError: failed("Could not save the formulas."),
  });

  return { addSalary, removeSalary, savePayment, saveCurrency, saveStructure };
}
