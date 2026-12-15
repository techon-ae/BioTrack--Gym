import { BadRequestException } from "@nestjs/common";
import { cardNoProblem } from "@biometric/shared";
import type { MemberProfileDto } from "./dto/member-profile.dto";

/** The optional personal columns of `members` (gender and privilege are checked by the DTO and the DB). */
export interface ProfileColumns {
  mobile: string | null;
  gender: string | null;
  birth_date: string | null;
  passport_no: string | null;
  reference_no: string | null;
  card_no: string | null;
  device_privilege: string;
}

const text = (value: string | undefined) => value?.trim() || null;

function checked(columns: ProfileColumns): ProfileColumns {
  const problem = columns.card_no ? cardNoProblem(columns.card_no) : null;
  if (problem) throw new BadRequestException(problem);
  return columns;
}

/** Values for a new member; anything not given is empty (privilege: normal user). */
export function profileForCreate(dto: MemberProfileDto): ProfileColumns {
  return checked({
    mobile: text(dto.mobile),
    gender: dto.gender || null,
    birth_date: dto.birthDate || null,
    passport_no: text(dto.passportNo),
    reference_no: text(dto.referenceNo),
    card_no: text(dto.cardNo),
    device_privilege: dto.devicePrivilege ?? "USER",
  });
}

/** Values after an update: what was sent replaces the old value, what was not sent stays. */
export function profileForUpdate(dto: MemberProfileDto, current: ProfileColumns): ProfileColumns {
  return checked({
    mobile: dto.mobile !== undefined ? text(dto.mobile) : current.mobile,
    gender: dto.gender !== undefined ? dto.gender || null : current.gender,
    birth_date: dto.birthDate !== undefined ? dto.birthDate || null : current.birth_date,
    passport_no: dto.passportNo !== undefined ? text(dto.passportNo) : current.passport_no,
    reference_no: dto.referenceNo !== undefined ? text(dto.referenceNo) : current.reference_no,
    card_no: dto.cardNo !== undefined ? text(dto.cardNo) : current.card_no,
    device_privilege: dto.devicePrivilege ?? current.device_privilege,
  });
}
