import type { VerifyModeValue } from "../types";

/**
 * How a Timmy terminal says a person was recognised (its `mode` field). From the vendor's
 * "websocket+json protocol" sendlog example: 1 fingerprint, 2 password, 3 card, 8 face. (A note in the same
 * document lists them in another order; the example is the one that matches real data, where face is 8.)
 */
export function timmyVerifyMode(mode: unknown): VerifyModeValue | undefined {
  switch (Number(mode)) {
    case 8:
      return "FACE";
    case 1:
      return "FINGERPRINT";
    case 2:
      return "PASSWORD";
    case 3:
      return "CARD";
    default:
      return mode === undefined || mode === null ? undefined : "OTHER";
  }
}
