/**
 * Files attached to a request (a sick note, a training invitation). Pure rules shared by the API
 * and the web. The type is read from the file's first bytes, never from its name.
 */

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_REQUEST = 5;
export const ATTACHMENT_ACCEPT = "application/pdf,image/jpeg,image/png";

export type AttachmentType = "application/pdf" | "image/jpeg" | "image/png";

export interface RequestAttachmentItem {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadedByName: string | null;
  createdAt: string;
}

const SIGNATURES: [AttachmentType, number[]][] = [
  ["application/pdf", [0x25, 0x50, 0x44, 0x46, 0x2d]],
  ["image/jpeg", [0xff, 0xd8, 0xff]],
  ["image/png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
];

/** The real type of the file, or null when it is not a PDF, JPEG or PNG. */
export function attachmentType(bytes: Uint8Array): AttachmentType | null {
  return SIGNATURES.find(([, sig]) => bytes.length >= sig.length && sig.every((b, i) => bytes[i] === b))?.[0] ?? null;
}

/** A file name safe to store and to send back: no folders or control characters, at most 150 characters. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f"<>|:*?]/g, "").trim();
  if (!clean || clean === "." || clean === "..") return "attachment";
  if (clean.length <= 150) return clean;
  const dot = clean.lastIndexOf(".");
  const ext = dot > 0 && clean.length - dot <= 10 ? clean.slice(dot) : "";
  return clean.slice(0, 150 - ext.length) + ext;
}
