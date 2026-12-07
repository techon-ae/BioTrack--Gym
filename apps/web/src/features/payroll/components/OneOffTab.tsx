import React, { useEffect, useState } from "react";
import { Button, FilterBar, Input, Plus, SearchField, Switch, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import type { PayrollEntryKind } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { lastMonth } from "../lib/run-format";
import { EntriesPanel } from "./EntriesPanel";
import { LoansPanel } from "./LoansPanel";

type View = PayrollEntryKind | "LOANS";

const ADD_LABEL: Record<View, string> = {
  EXTRA: "Add extra",
  ADVANCE: "Add advance",
  REIMBURSEMENT: "Add reimbursement",
  LOANS: "Add loan",
};

/** One-off pay (ZKBio Time's Extra Fund, Salary Advance, Reimbursement and Loan), month by month. */
export const OneOffTab: React.FC<{ can: CanFn }> = ({ can }) => {
  const [view, setView] = useState<View>("EXTRA");
  const [month, setMonth] = useState(lastMonth);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ToggleGroup type="single" variant="segmented" aria-label="Kind of one-off pay" value={view} onValueChange={(v) => v && setView(v as View)}>
          <ToggleGroupItem value="EXTRA">Extras</ToggleGroupItem>
          <ToggleGroupItem value="ADVANCE">Advances</ToggleGroupItem>
          <ToggleGroupItem value="REIMBURSEMENT">Reimbursements</ToggleGroupItem>
          <ToggleGroupItem value="LOANS">Loans</ToggleGroupItem>
        </ToggleGroup>
        {can("payroll", "create") && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            {ADD_LABEL[view]}
          </Button>
        )}
      </div>
      <FilterBar className="justify-start">
        {view === "LOANS" ? (
          <label htmlFor="loans-all" className="flex items-center gap-2 text-sm text-ink-2">
            <Switch id="loans-all" checked={showAll} onCheckedChange={setShowAll} />
            Show loans already paid back
          </label>
        ) : (
          <Input type="month" aria-label="Month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="w-44" />
        )}
        <SearchField value={searchText} onValueChange={setSearchText} placeholder="Search name or ID..." />
      </FilterBar>
      {view === "LOANS" ? (
        <LoansPanel month={month} search={search} showAll={showAll} can={can} adding={adding} onAdded={() => setAdding(false)} />
      ) : (
        <EntriesPanel key={view} kind={view} month={month} search={search} can={can} adding={adding} onAdded={() => setAdding(false)} />
      )}
    </div>
  );
};
