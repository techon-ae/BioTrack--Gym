import { createHash } from "node:crypto";

/**
 * Cloudinary REST calls with plain fetch (no SDK). Signing rule from Cloudinary's "authentication
 * signatures" page: every sent field except file, cloud_name, resource_type and api_key, as
 * name=value sorted by name and joined with "&", then the API secret appended, then SHA-1 (hex).
 */
export function signParams(params: Record<string, string | number | boolean>, apiSecret: string): string {
  const text = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1").update(text + apiSecret).digest("hex");
}

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export interface CloudinaryUpload {
  publicId: string;
  /** https address of the stored picture. */
  url: string;
}

const TIMEOUT_MS = 20_000;

async function post(config: CloudinaryConfig, action: "upload" | "destroy", body: FormData): Promise<Record<string, unknown>> {
  const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/image/${action}`, {
    method: "POST",
    body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const json = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
  if (!res.ok) throw new Error(`Cloudinary ${action} failed (${res.status}): ${json?.error?.message ?? "no details"}`);
  return (json ?? {}) as Record<string, unknown>;
}

/** Stores a picture under `publicId`, replacing an older one with the same id. */
export async function uploadImage(config: CloudinaryConfig, bytes: Buffer, contentType: string, publicId: string): Promise<CloudinaryUpload> {
  const signed = { invalidate: "true", overwrite: "true", public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const form = new FormData();
  form.set("file", new Blob([new Uint8Array(bytes)], { type: contentType }), "image");
  for (const [key, value] of Object.entries(signed)) form.set(key, String(value));
  form.set("api_key", config.apiKey);
  form.set("signature", signParams(signed, config.apiSecret));
  const result = await post(config, "upload", form);
  const url = result.secure_url;
  const id = result.public_id;
  if (typeof url !== "string" || typeof id !== "string") throw new Error("Cloudinary answered without a picture address");
  return { publicId: id, url };
}

/** Removes a picture. A picture that is already gone is not an error. */
export async function destroyImage(config: CloudinaryConfig, publicId: string): Promise<void> {
  const signed = { invalidate: "true", public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const form = new FormData();
  for (const [key, value] of Object.entries(signed)) form.set(key, String(value));
  form.set("api_key", config.apiKey);
  form.set("signature", signParams(signed, config.apiSecret));
  const result = await post(config, "destroy", form);
  if (result.result !== "ok" && result.result !== "not found") throw new Error(`Cloudinary destroy answered "${String(result.result)}"`);
}
