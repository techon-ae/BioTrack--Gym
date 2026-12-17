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
  nationality: string | null;
  national_id: string | null;
  id_expiry_date: string | null;
  address: string | null;
  city: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  blood_group: string | null;
  height_cm: string | null;
  weight_kg: string | null;
  medical_notes: string | null;
  fitness_goal: string | null;
  source: string | null;
  notes: string | null;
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
    nationality: text(dto.nationality),
    national_id: text(dto.nationalId),
    id_expiry_date: dto.idExpiryDate || null,
    address: text(dto.address),
    city: text(dto.city),
    emergency_contact_name: text(dto.emergencyContactName),
    emergency_contact_phone: text(dto.emergencyContactPhone),
    blood_group: dto.bloodGroup || null,
    height_cm: text(dto.heightCm),
    weight_kg: text(dto.weightKg),
    medical_notes: text(dto.medicalNotes),
    fitness_goal: dto.fitnessGoal || null,
    source: dto.source || null,
    notes: text(dto.notes),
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
    nationality: dto.nationality !== undefined ? text(dto.nationality) : current.nationality,
    national_id: dto.nationalId !== undefined ? text(dto.nationalId) : current.national_id,
    id_expiry_date: dto.idExpiryDate !== undefined ? dto.idExpiryDate || null : current.id_expiry_date,
    address: dto.address !== undefined ? text(dto.address) : current.address,
    city: dto.city !== undefined ? text(dto.city) : current.city,
    emergency_contact_name: dto.emergencyContactName !== undefined ? text(dto.emergencyContactName) : current.emergency_contact_name,
    emergency_contact_phone: dto.emergencyContactPhone !== undefined ? text(dto.emergencyContactPhone) : current.emergency_contact_phone,
    blood_group: dto.bloodGroup !== undefined ? dto.bloodGroup || null : current.blood_group,
    height_cm: dto.heightCm !== undefined ? text(dto.heightCm) : current.height_cm,
    weight_kg: dto.weightKg !== undefined ? text(dto.weightKg) : current.weight_kg,
    medical_notes: dto.medicalNotes !== undefined ? text(dto.medicalNotes) : current.medical_notes,
    fitness_goal: dto.fitnessGoal !== undefined ? dto.fitnessGoal || null : current.fitness_goal,
    source: dto.source !== undefined ? dto.source || null : current.source,
    notes: dto.notes !== undefined ? text(dto.notes) : current.notes,
  });
}
