import React, { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Download } from "lucide-react";
import { Button, FormDialog, FormField, toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { ExcelIcon } from "./ExcelIcon";
import { tr } from "@/i18n";

const SHOWN_ERRORS = 15;

export interface ExcelImportResult {
  total: number;
  valid: number;
  saved: number;
  applied: boolean;
  errors: { row: number; message: string }[];
}

interface ExcelImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  templateHint: string;
  onDownloadTemplate: () => Promise<void>;
  /** `check` true only checks the file; false saves the good lines. */
  onImport: (file: File, check: boolean) => Promise<ExcelImportResult>;
  /** The submit button, e.g. "Add 12 members". */
  submitLabel: (ready: number) => string;
  /** Said when saving worked, e.g. "12 members added." */
  savedText: (saved: number) => string;
  onDone: () => void;
}

/**
 * Add many records from an Excel file. The file is checked as soon as it is chosen (nothing is saved yet),
 * the problems are listed by row, and the submit button saves the good lines.
 */
export const ExcelImportDialog: React.FC<ExcelImportDialogProps> = ({
  open,
  onOpenChange,
  title,
  description,
  templateHint,
  onDownloadTemplate,
  onImport,
  submitLabel,
  savedText,
  onDone,
}) => {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<ExcelImportResult | null>(null);
  const [done, setDone] = useState<ExcelImportResult | null>(null);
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
      setCheck(await onImport(picked, true));
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not read the file.")));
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
      const result = await onImport(file, false);
      setDone(result);
      if (result.saved > 0) {
        toast.success(savedText(result.saved));
        onDone();
      }
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not import the file.")));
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
      title={title}
      description={description}
      onSubmit={submit}
      submitLabel={check ? submitLabel(check.valid) : tr("Import")}
      loadingLabel={tr("Working...")}
      isLoading={busy}
      cancelLabel={done ? tr("Close") : tr("Cancel")}
      submitDisabled={!check || check.valid === 0 || done !== null}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white p-3">
          <div className="flex items-center gap-3">
            <ExcelIcon className="h-9 w-9 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-ink">{tr("Start from the template")}</p>
              <p className="text-xs text-ink-2">{templateHint}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 gap-1.5"
            onClick={() => onDownloadTemplate().catch((err) => toast.error(errorMessage(err, tr("Could not download the template."))))}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {tr("Template")}
          </Button>
        </div>

        <FormField label={tr("Excel file (.xlsx)")} htmlFor="excel-import-file" hint={tr("Up to 1,000 lines. Nothing is saved until you press the button below.")}>
          <input
            ref={input}
            id="excel-import-file"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            disabled={busy || done !== null}
            onChange={(e) => void choose(e.target.files?.[0])}
            className="block w-full text-sm text-ink-2 file:me-3 file:rounded-lg file:border file:border-line file:bg-white file:px-3 file:py-2 file:text-sm file:font-medium file:text-ink hover:file:bg-primary-soft"
          />
        </FormField>

        {result && (
          <div className="space-y-2" aria-live="polite">
            <p className="flex items-center gap-2 text-sm font-medium text-ink">
              {problems.length === 0 ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-4 w-4 text-amber-600" aria-hidden="true" />
              )}
              {done
                ? `${savedText(done.saved)}${problems.length ? tr(" {length} line{v} not done.", { length: problems.length, v: problems.length === 1 ? "" : "s" }) : ""}`
                : tr("{total} line{v} read: {valid} ready{v2}.", { total: result.total, v: result.total === 1 ? "" : "s", valid: result.valid, v2: problems.length ? tr(", {length} with a problem", { length: problems.length }) : "" })}
            </p>
            {problems.length > 0 && (
              <ul className="max-h-52 space-y-1 overflow-y-auto rounded-lg bg-rose-50 p-3 text-xs text-rose-700">
                {problems.slice(0, SHOWN_ERRORS).map((p, i) => (
                  <li key={`${p.row}-${i}`}>
                    <span className="font-semibold">{tr("Row {row}:", { row: p.row })}</span> {p.message}
                  </li>
                ))}
                {problems.length > SHOWN_ERRORS && <li>{tr("...and {v} more.", { v: problems.length - SHOWN_ERRORS })}</li>}
              </ul>
            )}
            {!done && problems.length > 0 && result.valid > 0 && (
              <p className="text-xs text-ink-2">{tr("Lines with a problem are skipped. Fix them in the file and upload again, or import the ready ones now.")}</p>
            )}
          </div>
        )}
      </div>
    </FormDialog>
  );
};
