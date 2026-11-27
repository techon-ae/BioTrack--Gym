// The password rule, shared by the API (which enforces it) and the web forms (which show it).

export const MIN_PASSWORD_LENGTH = 6;

/** bcrypt reads only the first 72 bytes, so a longer password would be cut without anyone knowing. */
export const MAX_PASSWORD_BYTES = 72;

export const PASSWORD_HINT = `At least ${MIN_PASSWORD_LENGTH} characters.`;

/** Why this password is not allowed, in plain English; null when it is fine. */
export function passwordProblem(password: string): string | null {
  if (!password.trim()) return "Enter a password.";
  if (password.length < MIN_PASSWORD_LENGTH) return `The password needs at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) return "The password is too long (at most 72 characters).";
  return null;
}

const SETS = {
  upper: "ABCDEFGHJKLMNPQRSTUVWXYZ",
  lower: "abcdefghijkmnopqrstuvwxyz",
  digit: "23456789",
  symbol: "!@#$%*?-_",
};

/**
 * A random 14-character password with capitals, small letters, numbers and symbols. Characters that look
 * alike (0 O, 1 l I) are left out, since people type these by hand. Uses the platform's secure random numbers.
 */
export function generatePassword(length = 14): string {
  const pick = (chars: string) => {
    // Reject the top of the range so every character is equally likely.
    const limit = Math.floor(0x100000000 / chars.length) * chars.length;
    const buffer = new Uint32Array(1);
    do globalThis.crypto.getRandomValues(buffer);
    while (buffer[0] >= limit);
    return chars[buffer[0] % chars.length];
  };
  const all = Object.values(SETS).join("");
  const out = Object.values(SETS).map(pick);
  while (out.length < length) out.push(pick(all));
  // Shuffle, so the first four are not always in the same order.
  for (let i = out.length - 1; i > 0; i--) {
    const j = Number(pick("0123456789") + pick("0123456789")) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.join("");
}
