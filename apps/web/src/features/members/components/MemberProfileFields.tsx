import React from "react";
import { FormField, Input, Select, DatePicker } from "@biometric/ui";
import { DEVICE_PRIVILEGES, DEVICE_PRIVILEGE_LABEL, GENDERS, GENDER_LABEL } from "@biometric/shared";

export interface MemberProfileValues {
  mobile: string;
  gender: string;
  birthDate: string;
  passportNo: string;
  cardNo: string;
  devicePrivilege: string;
}

interface FieldProps {
  values: MemberProfileValues;
  onChange: (patch: Partial<MemberProfileValues>) => void;
}

/* One component per field, so the register and edit forms can place them in their own sections. */

export const GenderField: React.FC<FieldProps> = ({ values, onChange }) => (
  <Select label="Gender" value={values.gender} onChange={(e) => onChange({ gender: e.target.value })}>
    <option value="">Not set</option>
    {GENDERS.map((g) => (
      <option key={g} value={g}>
        {GENDER_LABEL[g]}
      </option>
    ))}
  </Select>
);

export const BirthdayField: React.FC<FieldProps> = ({ values, onChange }) => (
  <FormField label="Birthday" htmlFor="member-birthday">
    <DatePicker id="member-birthday" value={values.birthDate} onChange={(v) => onChange({ birthDate: v })} />
  </FormField>
);

export const MobileField: React.FC<FieldProps> = ({ values, onChange }) => (
  <FormField label="Mobile" htmlFor="member-mobile">
    <Input id="member-mobile" value={values.mobile} onChange={(e) => onChange({ mobile: e.target.value })} placeholder="+971 50 123 4567" />
  </FormField>
);

export const PassportField: React.FC<FieldProps> = ({ values, onChange }) => (
  <FormField label="Passport No" htmlFor="member-passport">
    <Input id="member-passport" value={values.passportNo} onChange={(e) => onChange({ passportNo: e.target.value })} placeholder="N1234567" />
  </FormField>
);

export const CardField: React.FC<FieldProps> = ({ values, onChange }) => (
  <FormField label="Card No" htmlFor="member-card" hint="Digits the terminal reads from the card.">
    <Input
      id="member-card"
      value={values.cardNo}
      onChange={(e) => onChange({ cardNo: e.target.value.replace(/\D/g, "").slice(0, 10) })}
      inputMode="numeric"
      placeholder="Optional"
      className="font-mono"
    />
  </FormField>
);

export const PrivilegeField: React.FC<FieldProps> = ({ values, onChange }) => (
  <Select label="Device privilege" value={values.devicePrivilege} onChange={(e) => onChange({ devicePrivilege: e.target.value })}>
    {DEVICE_PRIVILEGES.map((p) => (
      <option key={p} value={p}>
        {DEVICE_PRIVILEGE_LABEL[p]}
      </option>
    ))}
  </Select>
);
