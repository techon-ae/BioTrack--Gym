import React from "react";
import { ExcelImportDialog } from "@/components/ExcelImportDialog";
import { shiftsApi } from "../services/shifts.service";

const people = (n: number) => (n === 1 ? "person" : "people");

/** Assign shifts to many people from an Excel file, through the normal assignment rules. */
export const ImportAssignmentsDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}> = ({ open, onOpenChange, onDone }) => (
  <ExcelImportDialog
    open={open}
    onOpenChange={onOpenChange}
    title="Assign shifts from Excel"
    description="One line per person: employee ID, shift, start date and an optional end date."
    templateHint="It lists your shift names and has an example line."
    onDownloadTemplate={shiftsApi.downloadAssignmentsTemplate}
    onImport={shiftsApi.importAssignments}
    submitLabel={(n) => `Assign ${n} ${people(n)}`}
    savedText={(n) => `${n} ${people(n)} assigned.`}
    onDone={onDone}
  />
);
