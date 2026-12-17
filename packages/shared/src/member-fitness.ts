/** Fitness and personal details kept on a member (all optional). */

export const FITNESS_GOALS = ["LOSE_WEIGHT", "BUILD_MUSCLE", "GENERAL_FITNESS", "STRENGTH", "ENDURANCE", "REHAB", "OTHER"] as const;
export type FitnessGoal = (typeof FITNESS_GOALS)[number];
export const FITNESS_GOAL_LABEL: Record<FitnessGoal, string> = {
  LOSE_WEIGHT: "Lose weight",
  BUILD_MUSCLE: "Build muscle",
  GENERAL_FITNESS: "General fitness",
  STRENGTH: "Strength",
  ENDURANCE: "Endurance",
  REHAB: "Recovery or rehab",
  OTHER: "Other",
};

/** How the member first heard of the gym (GymCare's "Channel info"). */
export const MEMBER_SOURCES = ["WALK_IN", "REFERRAL", "SOCIAL_MEDIA", "ADVERTISEMENT", "WEBSITE", "OTHER"] as const;
export type MemberSource = (typeof MEMBER_SOURCES)[number];
export const MEMBER_SOURCE_LABEL: Record<MemberSource, string> = {
  WALK_IN: "Walk-in",
  REFERRAL: "Referral",
  SOCIAL_MEDIA: "Social media",
  ADVERTISEMENT: "Advertisement",
  WEBSITE: "Website",
  OTHER: "Other",
};

export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

/** Whole years between a birth date and a day ("YYYY-MM-DD"), or null when the birth date is missing or later than the day. */
export function ageOn(birthDate: string | null | undefined, day: string): number | null {
  if (!birthDate) return null;
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [y, m, d] = day.split("-").map(Number);
  if (!by || !y) return null;
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age -= 1;
  return age >= 0 ? age : null;
}

/** Body mass index (one decimal) from height in cm and weight in kg, or null when either is missing. */
export function bmiOf(heightCm: number | string | null | undefined, weightKg: number | string | null | undefined): number | null {
  const h = Number(heightCm);
  const w = Number(weightKg);
  if (!h || !w || h <= 0 || w <= 0) return null;
  return Math.round((w / ((h / 100) * (h / 100))) * 10) / 10;
}

/** The usual BMI bands (WHO), as a short label. */
export function bmiBand(bmi: number): string {
  if (bmi < 18.5) return "Underweight";
  if (bmi < 25) return "Normal";
  if (bmi < 30) return "Overweight";
  return "Obese";
}
