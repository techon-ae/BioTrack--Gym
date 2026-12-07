import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import type { PayrollReceipt, PayrollReportKind } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { payrollApi, type EntryInput, type EntryListParams, type LoanInput, type LoanListParams, type PayrollReportParams } from "../services/payroll.service";

export const usePayrollEntries = (params: EntryListParams) =>
  useQuery({ queryKey: ["payroll", "entries", params], queryFn: () => payrollApi.entries(params), placeholderData: keepPreviousData });

export const usePayrollLoans = (params: LoanListParams) =>
  useQuery({ queryKey: ["payroll", "loans", params], queryFn: () => payrollApi.loans(params), placeholderData: keepPreviousData });

export const usePayrollReceipts = (entryId: string | null) =>
  useQuery({ queryKey: ["payroll", "receipts", entryId], queryFn: () => payrollApi.receipts(entryId as string), enabled: Boolean(entryId) });

/** Changing one-off pay also changes the months' drafts, so every payroll query is read again. */
export function usePayrollEntryMutations() {
  const queryClient = useQueryClient();
  const done = (message: string) => () => {
    queryClient.invalidateQueries({ queryKey: ["payroll"] });
    toast.success(message);
  };
  const failed = (fallback: string) => (err: unknown) => toast.error(errorMessage(err, fallback));

  const saveEntry = useMutation({
    mutationFn: (v: { id?: string; input: EntryInput }) => payrollApi.saveEntry(v.id, v.input),
    onSuccess: done("Saved."),
    onError: failed("Could not save."),
  });
  const removeEntry = useMutation({
    mutationFn: (id: string) => payrollApi.removeEntry(id),
    onSuccess: done("Removed."),
    onError: failed("Could not remove it."),
  });
  const saveLoan = useMutation({
    mutationFn: (v: { id?: string; input: LoanInput }) => payrollApi.saveLoan(v.id, v.input),
    onSuccess: done("Loan saved."),
    onError: failed("Could not save the loan."),
  });
  const removeLoan = useMutation({
    mutationFn: (id: string) => payrollApi.removeLoan(id),
    onSuccess: done("Loan removed."),
    onError: failed("Could not remove the loan."),
  });
  const skipMonth = useMutation({
    mutationFn: (v: { id: string; month: string; skip: boolean }): Promise<unknown> => (v.skip ? payrollApi.skipMonth(v.id, v.month) : payrollApi.unskipMonth(v.id, v.month)),
    onSuccess: done("Instalments moved."),
    onError: failed("Could not change the instalments."),
  });
  const closeLoan = useMutation({
    mutationFn: (v: { id: string; month: string | null }): Promise<unknown> => (v.month ? payrollApi.closeLoan(v.id, v.month) : payrollApi.reopenLoan(v.id)),
    onSuccess: done("Loan updated."),
    onError: failed("Could not change the loan."),
  });
  return { saveEntry, removeEntry, saveLoan, removeLoan, skipMonth, closeLoan };
}

export function useReceiptMutations(entryId: string) {
  const queryClient = useQueryClient();
  const done = (message: string) => (data: PayrollReceipt[]) => {
    queryClient.setQueryData(["payroll", "receipts", entryId], data);
    queryClient.invalidateQueries({ queryKey: ["payroll", "entries"] });
    toast.success(message);
  };
  const add = useMutation({
    mutationFn: (file: File) => payrollApi.addReceipt(entryId, file),
    onSuccess: done("Receipt added."),
    onError: (err) => toast.error(errorMessage(err, "Could not add the receipt.")),
  });
  const remove = useMutation({
    mutationFn: (receiptId: string) => payrollApi.removeReceipt(entryId, receiptId),
    onSuccess: done("Receipt removed."),
    onError: (err) => toast.error(errorMessage(err, "Could not remove the receipt.")),
  });
  return { add, remove };
}

export const usePayrollReport = (kind: PayrollReportKind, params: PayrollReportParams, enabled: boolean) =>
  useQuery({ queryKey: ["payroll", "report", kind, params], queryFn: () => payrollApi.report(kind, params), placeholderData: keepPreviousData, enabled });

export const useMyPayslips = () => useQuery({ queryKey: ["payroll", "mine"], queryFn: payrollApi.myPayslips });
