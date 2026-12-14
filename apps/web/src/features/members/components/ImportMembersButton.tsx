import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@biometric/ui";
import { ExcelIcon } from "@/components/ExcelIcon";
import { ExcelImportDialog, type ExcelImportResult } from "@/components/ExcelImportDialog";
import { apiClient } from "@/lib/api-client";
import { downloadFile } from "@/lib/download-file";
import { tr } from "@/i18n";

const importFile = (file: File, check: boolean) => {
  const body = new FormData();
  body.append("file", file);
  return apiClient<ExcelImportResult>(`/members/import${check ? "?check=true" : ""}`, { method: "POST", body });
};

const memberWord = (n: number) => (n === 1 ? "member" : "members");

/** "Import from Excel" on the Members page: the button and its dialog. */
export const ImportMembersButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} className="gap-1.5">
        <ExcelIcon className="h-4 w-4" />
        {tr("Import from Excel")}
      </Button>
      <ExcelImportDialog
        open={open}
        onOpenChange={setOpen}
        title={tr("Add members from Excel")}
        description={tr("One line per new member. Existing members are not changed.")}
        templateHint={tr("It lists your branches, departments and designations.")}
        onDownloadTemplate={() => downloadFile("/members/import/template", "members-template.xlsx")}
        onImport={importFile}
        submitLabel={(n) => tr("Add {n} {word}", { n, word: tr(memberWord(n)) })}
        savedText={(n) => tr("{n} {word} added.", { n, word: tr(memberWord(n)) })}
        // New people change the lists, pickers and counts in several places.
        onDone={() => void queryClient.invalidateQueries()}
      />
    </>
  );
};
