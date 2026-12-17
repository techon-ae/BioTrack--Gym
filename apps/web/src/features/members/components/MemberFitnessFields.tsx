import React from "react";
import { FormField, FormSection, Input, Select, Textarea } from "@biometric/ui";
import { BLOOD_GROUPS, FITNESS_GOALS, FITNESS_GOAL_LABEL, MEMBER_SOURCES, MEMBER_SOURCE_LABEL, bmiBand, bmiOf } from "@biometric/shared";
import { DatePicker } from "@biometric/ui";
import { tr } from "@/i18n";
import { NATIONALITIES } from "../lib/nationalities";
import type { MemberProfileValues } from "./MemberProfileFields";

interface Props {
  values: MemberProfileValues;
  onChange: (patch: Partial<MemberProfileValues>) => void;
}

/** Keeps digits and at most one decimal point with one digit after it. */
const measure = (raw: string) => {
  const cleaned = raw.replace(/[^\d.]/g, "");
  const [whole, ...rest] = cleaned.split(".");
  return rest.length ? `${whole.slice(0, 3)}.${rest.join("").slice(0, 1)}` : whole.slice(0, 3);
};

export const IdentityFields: React.FC<Props> = ({ values, onChange }) => (
  <>
    <Select label={tr("Nationality")} value={values.nationality} onChange={(e) => onChange({ nationality: e.target.value })}>
      <option value="">{tr("Not set")}</option>
      {/* A value saved earlier as free text stays selectable. */}
      {values.nationality && !(NATIONALITIES as readonly string[]).includes(values.nationality) && <option value={values.nationality}>{values.nationality}</option>}
      {NATIONALITIES.map((n) => (
        <option key={n} value={n}>
          {n}
        </option>
      ))}
    </Select>
    <FormField label={tr("ID number")} htmlFor="member-national-id" hint={tr("National or Emirates ID.")}>
      <Input id="member-national-id" value={values.nationalId} onChange={(e) => onChange({ nationalId: e.target.value })} maxLength={50} />
    </FormField>
    <FormField label={tr("ID expiry date")} htmlFor="member-id-expiry">
      <DatePicker id="member-id-expiry" value={values.idExpiryDate} onChange={(v) => onChange({ idExpiryDate: v })} />
    </FormField>
  </>
);

export const ContactExtraFields: React.FC<Props> = ({ values, onChange }) => (
  <>
    <div className="sm:col-span-2">
      <FormField label={tr("Address")} htmlFor="member-address">
        <Input id="member-address" value={values.address} onChange={(e) => onChange({ address: e.target.value })} maxLength={500} />
      </FormField>
    </div>
    <FormField label={tr("City")} htmlFor="member-city">
      <Input id="member-city" value={values.city} onChange={(e) => onChange({ city: e.target.value })} maxLength={100} />
    </FormField>
    <span className="hidden sm:block" />
    <FormField label={tr("Emergency contact name")} htmlFor="member-emergency-name">
      <Input id="member-emergency-name" value={values.emergencyContactName} onChange={(e) => onChange({ emergencyContactName: e.target.value })} maxLength={100} />
    </FormField>
    <FormField label={tr("Emergency contact phone")} htmlFor="member-emergency-phone">
      <Input id="member-emergency-phone" value={values.emergencyContactPhone} onChange={(e) => onChange({ emergencyContactPhone: e.target.value })} maxLength={40} />
    </FormField>
  </>
);

export const SourceField: React.FC<Props> = ({ values, onChange }) => (
  <Select label={tr("How did they hear of us")} value={values.source} onChange={(e) => onChange({ source: e.target.value })}>
    <option value="">{tr("Not set")}</option>
    {MEMBER_SOURCES.map((s) => (
      <option key={s} value={s}>
        {tr(MEMBER_SOURCE_LABEL[s])}
      </option>
    ))}
  </Select>
);

/** Height, weight (with BMI), blood group, goal and health notes. */
export const FitnessSection: React.FC<Props> = ({ values, onChange }) => {
  const bmi = bmiOf(Number(values.heightCm), Number(values.weightKg));
  return (
    <FormSection title={tr("Fitness and health")}>
      <FormField label={tr("Height (cm)")} htmlFor="member-height">
        <Input id="member-height" inputMode="decimal" value={values.heightCm} onChange={(e) => onChange({ heightCm: measure(e.target.value) })} placeholder="172" />
      </FormField>
      <FormField
        label={tr("Weight (kg)")}
        htmlFor="member-weight"
        hint={bmi ? `${tr("BMI")} ${bmi.toFixed(1)}: ${tr(bmiBand(bmi))}` : undefined}
      >
        <Input id="member-weight" inputMode="decimal" value={values.weightKg} onChange={(e) => onChange({ weightKg: measure(e.target.value) })} placeholder="68" />
      </FormField>
      <Select label={tr("Blood group")} value={values.bloodGroup} onChange={(e) => onChange({ bloodGroup: e.target.value })}>
        <option value="">{tr("Not set")}</option>
        {BLOOD_GROUPS.map((b) => (
          <option key={b} value={b}>
            {b}
          </option>
        ))}
      </Select>
      <Select label={tr("Fitness goal")} value={values.fitnessGoal} onChange={(e) => onChange({ fitnessGoal: e.target.value })}>
        <option value="">{tr("Not set")}</option>
        {FITNESS_GOALS.map((g) => (
          <option key={g} value={g}>
            {tr(FITNESS_GOAL_LABEL[g])}
          </option>
        ))}
      </Select>
      <div className="sm:col-span-2">
        <FormField label={tr("Medical notes")} htmlFor="member-medical" hint={tr("Injuries, conditions, allergies.")}>
          <Textarea id="member-medical" rows={2} value={values.medicalNotes} onChange={(e) => onChange({ medicalNotes: e.target.value })} maxLength={2000} />
        </FormField>
      </div>
      <div className="sm:col-span-2">
        <FormField label={tr("Notes")} htmlFor="member-notes">
          <Textarea id="member-notes" rows={2} value={values.notes} onChange={(e) => onChange({notes: e.target.value })} maxLength={2000} />
        </FormField>
      </div>
    </FormSection>
  );
};
