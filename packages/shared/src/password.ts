// Password rules, shared by the API (which enforces them) and the web forms (which show them).

export const PASSWORD_LEVELS = ["BASIC", "MEDIUM", "STRONG"] as const;
export type PasswordLevel = (typeof PASSWORD_LEVELS)[number];

export const DEFAULT_PASSWORD_LEVEL: PasswordLevel = "MEDIUM";

/** bcrypt reads only the first 72 bytes, so a longer password would be cut without anyone knowing. */
export const MAX_PASSWORD_BYTES = 72;

export const PASSWORD_RULES: Record<PasswordLevel, { label: string; minLength: number; text: string }> = {
  BASIC: { label: "Basic", minLength: 6, text: "At least 6 characters." },
  MEDIUM: { label: "Medium", minLength: 8, text: "At least 8 characters, with a letter and a number." },
  STRONG: {
    label: "Strong",
    minLength: 10,
    text: "At least 10 characters, with a capital letter, a small letter, a number and a symbol.",
  },
};

export const asPasswordLevel = (value: unknown): PasswordLevel =>
  PASSWORD_LEVELS.includes(value as PasswordLevel) ? (value as PasswordLevel) : DEFAULT_PASSWORD_LEVEL;

/** Why this password is not allowed at this level, in plain English; null when it is fine. */
export function passwordProblem(password: string, level: PasswordLevel, username?: string | null): string | null {
  const rule = PASSWORD_RULES[level];
  if (!password.trim()) return "Enter a password.";
  if (password.length < rule.minLength) return `The password needs at least ${rule.minLength} characters.`;
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) return "The password is too long (at most 72 characters).";
  if (username && password.toLowerCase() === username.trim().toLowerCase()) return "The password cannot be the same as the username.";
  if (level === "MEDIUM" && !(/\p{L}/u.test(password) && /\d/.test(password))) {
    return "The password needs at least one letter and one number.";
  }
  if (level === "STRONG") {
    const missing = [
      /\p{Lu}/u.test(password) ? null : "a capital letter",
      /\p{Ll}/u.test(password) ? null : "a small letter",
      /\d/.test(password) ? null : "a number",
      /[^\p{L}\d\s]/u.test(password) ? null : "a symbol",
    ].filter(Boolean);
    if (missing.length) return `The password needs ${missing.join(", ")}.`;
  }
  return null;
}

const SETS = {
  upper: "ABCDEFGHJKLMNPQRSTUVWXYZ",
  lower: "abcdefghijkmnopqrstuvwxyz",
  digit: "23456789",
  symbol: "!@#$%*?-_",
};

/**
 * A random 14-character password that passes every level. Characters that look alike (0 O, 1 l I) are
 * left out, since people type these by hand. Uses the platform's secure random numbers.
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
