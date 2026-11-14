import type { DevicePunch, PunchStateValue, VerifyModeValue } from "../types";

/**
 * ZKTeco attendance records come in different sizes depending on the firmware: 40 bytes on
 * older terminals, 49 bytes on newer face terminals (SpeedFace and similar). The field offsets
 * are the same in both, only the record length differs:
 *   0  uint16  internal user serial
 *   2  char[24] user id (PIN), NUL padded
 *   26 uint8   verify type
 *   27 uint32  encoded wall-clock time
 *   31 uint8   punch state
 */
const KNOWN_RECORD_SIZES = [40, 49] as const;
const MIN_RECORD_SIZE = 32;

const VERIFY_MODES: Record<number, VerifyModeValue> = {
  1: "FINGERPRINT",
  3: "PASSWORD",
  4: "CARD",
  15: "FACE",
};

const PUNCH_STATES: Record<number, PunchStateValue> = {
  0: "CHECK_IN",
  1: "CHECK_OUT",
  2: "BREAK_OUT",
  3: "BREAK_IN",
  4: "OT_IN",
  5: "OT_OUT",
};

/** Verify type byte of a record or live event, as the app names it. */
export const verifyModeOf = (code: number): VerifyModeValue => VERIFY_MODES[code] ?? "OTHER";

/** Punch state byte of a record or live event, as the app names it. */
export const punchStateOf = (code: number): PunchStateValue => PUNCH_STATES[code] ?? "UNKNOWN";

const pad = (n: number) => String(n).padStart(2, "0");

/** Decodes the device's packed time into "YYYY-MM-DD HH:mm:ss" without any time-zone shift. */
export function decodeZkTime(encoded: number): string {
  let v = encoded;
  const second = v % 60;
  v = Math.floor(v / 60);
  const minute = v % 60;
  v = Math.floor(v / 60);
  const hour = v % 24;
  v = Math.floor(v / 24);
  const day = (v % 31) + 1;
  v = Math.floor(v / 31);
  const month = (v % 12) + 1;
  const year = Math.floor(v / 12) + 2000;
  return `${year}-${pad(month)}-${pad(day)} ${pad(hour)}:${pad(minute)}:${pad(second)}`;
}

/** Record length: the device's own log count when it divides the data, else the one known size that fits. */
export function detectRecordSize(dataLength: number, logCount: number): number {
  if (logCount > 0 && dataLength % logCount === 0 && dataLength / logCount >= MIN_RECORD_SIZE) {
    return dataLength / logCount;
  }
  const fits = KNOWN_RECORD_SIZES.filter((size) => dataLength % size === 0);
  if (fits.length === 1) return fits[0];
  throw new Error(`Cannot work out the attendance record size (${dataLength} bytes, ${logCount} logs)`);
}

/** Turns the GET_ATTENDANCE_LOGS reply (4-byte length header + records) into punches. */
export function decodeAttendanceLogs(buffer: Buffer, logCount: number): DevicePunch[] {
  if (buffer.length < 4) return [];
  const records = buffer.subarray(4, 4 + buffer.readUInt32LE(0));
  if (records.length === 0) return [];

  const size = detectRecordSize(records.length, logCount);
  const punches: DevicePunch[] = [];
  for (let offset = 0; offset + size <= records.length; offset += size) {
    const record = records.subarray(offset, offset + size);
    const pin = record.subarray(2, 26).toString("ascii").split("\0")[0].trim();
    const verifyCode = record[26];
    const stateCode = record[31];
    const time = decodeZkTime(record.readUInt32LE(27));
    punches.push({
      pin,
      time,
      state: punchStateOf(stateCode),
      verifyMode: verifyModeOf(verifyCode),
      raw: { userSn: record.readUInt16LE(0), pin, time, verifyCode, stateCode },
    });
  }
  return punches;
}
