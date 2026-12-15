import { eq, gym_settings } from "@biometric/db";
import type { DbOrTx } from "../../common/utils/db-or-tx";

/** The company's rules for members and memberships (table `gym_settings`; no row = these defaults). */
export interface GymRules {
  allowStop: boolean;
  employeeEditDays: number | null;
  autoMemberCode: boolean;
  memberCodePrefix: string;
  autoCardNo: boolean;
  requireMobile: boolean;
  uniqueMobile: boolean;
  requireReferenceNo: boolean;
  uniqueReferenceNo: boolean;
}

export const DEFAULT_GYM_RULES: GymRules = {
  allowStop: true,
  employeeEditDays: null,
  autoMemberCode: false,
  memberCodePrefix: "",
  autoCardNo: false,
  requireMobile: false,
  uniqueMobile: false,
  requireReferenceNo: false,
  uniqueReferenceNo: false,
};

export async function loadGymRules(db: DbOrTx, organizationId: string): Promise<GymRules> {
  const [row] = await db
    .select({
      allowStop: gym_settings.allow_stop,
      employeeEditDays: gym_settings.staff_edit_days,
      autoMemberCode: gym_settings.auto_member_code,
      memberCodePrefix: gym_settings.member_code_prefix,
      autoCardNo: gym_settings.auto_card_no,
      requireMobile: gym_settings.require_mobile,
      uniqueMobile: gym_settings.unique_mobile,
      requireReferenceNo: gym_settings.require_reference_no,
      uniqueReferenceNo: gym_settings.unique_reference_no,
    })
    .from(gym_settings)
    .where(eq(gym_settings.organization_id, organizationId));
  return row ?? DEFAULT_GYM_RULES;
}
