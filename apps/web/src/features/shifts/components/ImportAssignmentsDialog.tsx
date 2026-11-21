import React, { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Download } from "lucide-react";
import { Button, FormDialog, toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { ExcelIcon } from "./ExcelIcon";
import { shiftsApi, type AssignmentsImportResult } from "../services/shifts.service";

const SHOWN_ERRORS = 15;

/**
 * Assign shifts to many people from an Excel file. The file is checked as soon as it is chosen (nothing is
 * saved yet), the problems are listed by row, and "Assign" saves the good lines through the normal rules.
 */
export const ImportAssignmentsDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}> = ({ open, onOpenChange, onDone }) => {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<AssignmentsImportResult | null>(null);
  const [done, setDone] = useState<AssignmentsImportResult | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setFile(null);
    setCheck(null);
    setDone(null);
    if (input.current) input.current.value = "";
  };
  const close = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const choose = async (picked: File | undefined) => {
    setCheck(null);
    setDone(null);
    setFile(picked ?? null);
    if (!picked) return;
    setBusy(true);
    try {
      setCheck(await shiftsApi.importAssignments(picked, true));
    } catch (err) {
      toast.error(errorMessage(err, "Could not read the file."));
      setFile(null);
      if (input.current) input.current.value = "";
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !check || check.valid === 0) return;
    setBusy(true);
    try {
      const res = await shiftsApi.importAssignments(file, false);
      setDone(res);
      if (res.saved > 0) {
        toast.success(`${res.saved} ${res.saved === 1 ? "person" : "people"} assigned.`);
        onDone();
      }
    } catch (err) {
      toast.error(errorMessage(err, "Could not assign the shifts."));
    } finally {
      setBusy(false);
    }
  };

  const result = done ?? check;
  const problems = result?.errors ?? [];

  return (
    <FormDialog
      open={open}
      onOpenChange={close}
      size="md"
      title="Assign shifts from Excel"
      description="One line per person: employee ID, shift, start date and an optional end date."
      onSubmit={submit}
      submitLabel={check ? `Assign ${check.valid} ${check.valid === 1 ? "person" : "people"}` : "Assign"}
      loadingLabel="Working..."
      isLoading={busy}
      cancelLabel={done ? "Close" : "Cancel"}
      submitDisabled={!check || check.valid === 0 || done !== null}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white p-3">
          <div className="flex items-center gap-3">
            <ExcelIcon className="h-9 w-9 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-ink">Start from the template</p>
              <p className="text-xs text-ink-2">It lists your shift names and has an example line.</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 gap-1.5"
            onClick={() => shiftsApi.downloadAssignmentsTemplate().catch((err) => toast.error(errorMessage(err, "Could not download the template.")))}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Template
          </Button>
        </div>

        <div>
          <label htmlFor="assign-import-file" className="mb-1.5 block text-sm font-medium text-ink">
            Excel file (.xlsx)
          </label>
          <input
            ref={input}
            id="assign-import-file"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            disabled={busy || done !== null}
            onChange={(e) => void choose(e.target.files?.[0])}
            className="block w-full text-sm text-ink-2 file:mr-3 file:rounded-lg file:border file:border-line file:bg-white file:px-3 file:py-2 file:text-sm file:font-medium file:text-ink hover:file:bg-primary-soft"
          />
          <p className="mt-1 text-xs text-ink-3">Up to 1,000 lines. Nothing is saved until you press Assign.</p>
        </div>

        {result && (
          <div className="space-y-2" aria-live="polite">
            <p className="flex items-center gap-2 text-sm font-medium text-ink">
              {problems.length === 0 ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-4 w-4 text-amber-600" aria-hidden="true" />
              )}
              {done
                ? `${done.saved} assigned${problems.length ? `, ${problems.length} line${problems.length === 1 ? "" : "s"} not done` : ""}.`
                : `${result.total} line${result.total === 1 ? "" : "s"} read: ${result.valid} ready${problems.length ? `, ${problems.length} with a problem` : ""}.`}
            </p>
            {problems.length > 0 && (
              <ul className="max-h-52 space-y-1 overflow-y-auto rounded-lg bg-rose-50 p-3 text-xs text-rose-700">
                {problems.slice(0, SHOWN_ERRORS).map((p, i) => (
                  <li key={`${p.row}-${i}`}>
                    <span className="font-semibold">Row {p.row}:</span> {p.message}
                  </li>
                ))}
                {problems.length > SHOWN_ERRORS && <li>...and {problems.length - SHOWN_ERRORS} more.</li>}
              </ul>
            )}
            {!done && problems.length > 0 && result.valid > 0 && (
              <p className="text-xs text-ink-2">Lines with a problem are skipped. Fix them in the file and upload again, or assign the ready ones now.</p>
            )}
          </div>
        )}
      </div>
    </FormDialog>
  );
};
