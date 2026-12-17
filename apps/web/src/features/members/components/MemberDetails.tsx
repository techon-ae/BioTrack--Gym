import React from "react";
import { Card } from "@biometric/ui";
import type { MemberRecord } from "@biometric/shared";
import { FITNESS_GOAL_LABEL, MEMBER_SOURCE_LABEL, ageOn, bmiBand, bmiOf } from "@biometric/shared";
import { tr } from "@/i18n";

const GENDER = { MALE: "Male", FEMALE: "Female", OTHER: "Other" } as const;

const Group: React.FC<{ title: string; rows: [string, string | null | undefined][] }> = ({ title, rows }) => (
  <section>
    <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-2">{title}</h3>
    <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-ink-3">{tr(label)}</dt>
          <dd className="mt-0.5 break-words text-sm text-ink">{value || tr("Not set")}</dd>
        </div>
      ))}
    </dl>
  </section>
);

/** Everything saved about the person. */
export const MemberDetails: React.FC<{ member: MemberRecord }> = ({ member: e }) => {
  const age = e.birthDate ? ageOn(e.birthDate, new Date().toISOString().slice(0, 10)) : null;
  const bmi = bmiOf(Number(e.heightCm), Number(e.weightKg));
  return (
  <Card className="space-y-6 border border-slate-200 bg-white p-5">
    <Group
      title={tr("Work")}
      rows={[
        ["User ID", e.memberCode],
        ["Branch", e.branchName],
        ["Joined", e.joinDate],
        ["Ended", e.endDate ?? tr("Still employed")],
      ]}
    />
    <Group
      title={tr("Contact and personal")}
      rows={[
        ["Email", e.email],
        ["Mobile", e.mobile],
        ["Phone", e.phone],
        ["Gender", e.gender ? tr(GENDER[e.gender]) : null],
        ["Date of birth", e.birthDate],
        ["Age", age === null ? null : String(age)],
        ["Nationality", e.nationality],
        ["ID number", e.nationalId],
        ["ID expires", e.idExpiryDate],
        ["Passport number", e.passportNo],
        ["Reference number", e.referenceNo],
        ["Address", [e.address, e.city].filter(Boolean).join(", ")],
        ["Emergency contact", [e.emergencyContactName, e.emergencyContactPhone].filter(Boolean).join(" · ")],
        ["How they heard of us", e.source ? tr(MEMBER_SOURCE_LABEL[e.source as keyof typeof MEMBER_SOURCE_LABEL] ?? e.source) : null],
      ]}
    />
    <Group
      title={tr("Fitness and health")}
      rows={[
        ["Height", e.heightCm ? `${e.heightCm} cm` : null],
        ["Weight", e.weightKg ? `${e.weightKg} kg` : null],
        ["BMI", bmi ? `${bmi.toFixed(1)} (${tr(bmiBand(bmi))})` : null],
        ["Blood group", e.bloodGroup],
        ["Goal", e.fitnessGoal ? tr(FITNESS_GOAL_LABEL[e.fitnessGoal as keyof typeof FITNESS_GOAL_LABEL] ?? e.fitnessGoal) : null],
        ["Medical notes", e.medicalNotes],
        ["Notes", e.notes],
      ]}
    />
    <Group
      title={tr("Devices")}
      rows={[
        ["Card number", e.cardNo],
        ["Terminal access", e.devicePrivilege === "ADMIN" ? tr("Administrator") : tr("User")],
      ]}
    />
    <Group title={tr("Messages")} rows={[["WhatsApp", e.whatsappOptIn === false ? tr("Off for this member") : tr("On")]]} />
  </Card>
  );
};
