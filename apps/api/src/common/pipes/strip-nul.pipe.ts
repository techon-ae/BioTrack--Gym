import { Injectable, type ArgumentMetadata, type PipeTransform } from "@nestjs/common";

/** Deeper than any request the API accepts; stops a hostile body from recursing for ever. */
const MAX_DEPTH = 20;

function clean(value: unknown, depth: number): unknown {
  if (typeof value === "string") return value.includes("\u0000") ? value.replaceAll("\u0000", "") : value;
  if (depth >= MAX_DEPTH || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => clean(item, depth + 1));
  // Only plain objects: file buffers and the like are left as they are.
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clean(item, depth + 1)]));
}

/**
 * Removes the NUL character from everything a request sends. It cannot be saved in the database
 * (the request would fail with a server error), is never meant by a person, and some terminals pad
 * their text with it.
 */
@Injectable()
export class StripNulPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata) {
    return metadata.type === "custom" ? value : clean(value, 0);
  }
}
