import React from "react";
import { FormField, Select } from "@biometric/ui";
import type { MissingCheckoutResult } from "@biometric/shared";
import { RuleSection } from "../parts";
import type { SectionProps } from "./types";

export const CalculationSection: React.FC<SectionProps> = ({ draft, update, readOnly }) => (
  <RuleSection
    id="calculation"
    title="Missing check-out"
    description="What a day counts as when someone checked in and never checked out. Late and early leave are set on each timetable in Shifts (On time until and Can leave from), and so are the hours for a full and half day."
  >
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField
        label="Checked in but never checked out"
        htmlFor="missing-checkout"
        hint={
          draft.missingCheckoutResult === "INCOMPLETE"
            ? "The day waits for a fix (for example a missed punch request)."
            : "The day counts as absent."
        }
      >
        <Select
          id="missing-checkout"
          value={draft.missingCheckoutResult}
          disabled={readOnly}
          onChange={(e) => update({ missingCheckoutResult: e.target.value as MissingCheckoutResult })}
        >
          <option value="INCOMPLETE">Incomplete (to be fixed)</option>
          <option value="ABSENT">Absent</option>
        </Select>
      </FormField>
    </div>
  </RuleSection>
);
