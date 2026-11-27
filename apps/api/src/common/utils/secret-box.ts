import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Encrypts passwords the app must be able to use again (FTP and SFTP servers). AES-256-GCM; the key is
// derived from a server secret, so a copy of the database alone does not reveal them.

const keyOf = (secret: string) => createHash("sha256").update(`biotrack-secret-box:${secret}`).digest();

export function seal(secret: string, text: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyOf(secret), iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), data].map((p) => (typeof p === "string" ? p : p.toString("base64"))).join(":");
}

/** Throws when the value was sealed with another secret or was changed. */
export function open(secret: string, sealed: string): string {
  const [version, iv, tag, data] = sealed.split(":");
  if (version !== "v1" || !iv || !tag || data === undefined) throw new Error("Unreadable secret");
  const decipher = createDecipheriv("aes-256-gcm", keyOf(secret), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}
