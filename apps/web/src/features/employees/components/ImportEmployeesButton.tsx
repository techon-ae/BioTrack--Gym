import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@biometric/ui";
import { ExcelIcon } from "@/components/ExcelIcon";
import { ExcelImportDialog, type ExcelImportResult } from "@/components/ExcelImportDialog";
import { apiClient } from "@/lib/api-client";
import { downloadFile } from "@/lib/download-file";

const importFile = (file: File, check: boolean) => {
  const body = new FormData();
  body.append("file", file);
  return apiClient<ExcelImportResult>(`/employees/import${check ? "?check=true" : ""}`, { method: "POST", body });
};

const employeeWord = (n: number) => (n === 1 ? "employee" : "employees");

/** "Import from Excel" on the Employees page: the button and its dialog. */
export const ImportEmployeesButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} className="gap-1.5">
        <ExcelIcon className="h-4 w-4" />
        Import from Excel
      </Button>
      <ExcelImportDialog
        open={open}
        onOpenChange={setOpen}
        title="Add employees from Excel"
        description="One line per new employee. Existing employees are not changed."
        templateHint="It lists your branches, departments and designations."
        onDownloadTemplate={() => downloadFile("/employees/import/template", "employees-template.xlsx")}
        onImport={importFile}
        submitLabel={(n) => `Add ${n} ${employeeWord(n)}`}
        savedText={(n) => `${n} ${employeeWord(n)} added.`}
        // New people change the lists, pickers and counts in several places.
        onDone={() => void queryClient.invalidateQueries()}
      />
    </>
  );
};
