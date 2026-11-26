import React from "react";
import { FormField, Select } from "@biometric/ui";
import type { MissingCheckoutResult, PunchPairing } from "@biometric/shared";
import { RuleSection } from "../parts";
import type { SectionProps } from "./types";

export const CalculationSection: React.FC<SectionProps> = ({ draft, update, readOnly }) => (
  <RuleSection
    id="calculation"
    title="Punches and check-out"
    description="How worked time is read from punches, and what a day counts as when someone never checked out. Late and early leave are set on each timetable in Shifts (On time until and Can leave from), and so are the hours for a full and half day."
  >
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField
        label="Worked time"
        htmlFor="punch-pairing"
        hint={
          draft.punchPairing === "FIRST_LAST"
            ? "Going out during the day counts as work unless it is punched as a break."
            : "Punches are read in order as in, out, in, out. An odd number waits for a missing punch."
        }
      >
        <Select
          id="punch-pairing"
          value={draft.punchPairing}
          disabled={readOnly}
          onChange={(e) => update({ punchPairing: e.target.value as PunchPairing })}
        >
          <option value="FIRST_LAST">First punch to last punch</option>
          <option value="EVERY_PAIR">Count every in and out</option>
        </Select>
      </FormField>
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
