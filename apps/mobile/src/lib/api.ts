/** The same BioTrack API the web app uses. The phone sends its session as a Bearer token. */
export const DEFAULT_SERVER = process.env.EXPO_PUBLIC_API_URL || "https://biotec.techon.ae/api";

const TIMEOUT_MS = 20_000;

let server = DEFAULT_SERVER;
let token: string | null = null;
let onSignedOut: (() => void) | null = null;

export const apiConfig = {
  get server() {
    return server;
  },
  setServer(next: string) {
    server = next;
  },
  setToken(next: string | null) {
    token = next;
  },
  /** Called when the server says the session is over. */
  setSignedOutHandler(handler: (() => void) | null) {
    onSignedOut = handler;
  },
};

/**
 * "biotec.techon.ae" becomes "https://biotec.techon.ae/api". Plain http is accepted only in a
 * development build, because the password would travel unprotected.
 */
export function parseServer(input: string): { url: string } | { problem: string } {
  let text = input.trim().replace(/\/+$/, "");
  if (!text) return { problem: "Enter the server address." };
  if (!/^[a-z]+:\/\//i.test(text)) text = `https://${text}`;
  const match = /^(https?):\/\/([^/?#\s@]+)(\/[^?#\s]*)?$/i.exec(text);
  if (!match) return { problem: "This is not a web address." };
  if (match[1].toLowerCase() === "http" && !__DEV__) return { problem: "Use an https:// address." };
  return { url: /\/api$/i.test(text) ? text : `${text}/api` };
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** `body` is sent as JSON, or as a file upload when it is a FormData. */
export async function api<T>(path: string, options: { method?: string; body?: unknown; timeoutMs?: number } = {}): Promise<T> {
  const sentToken = token;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), options.timeoutMs ?? TIMEOUT_MS);
  // A file upload sets its own Content-Type, with the multipart boundary.
  const upload = options.body instanceof FormData ? options.body : null;
  let response: Response;
  let text: string;
  try {
    response = await fetch(`${server}${path}`, {
      method: options.method ?? "GET",
      headers: {
        Accept: "application/json",
        "X-Client": "mobile",
        ...(options.body !== undefined && !upload && { "Content-Type": "application/json" }),
        ...(sentToken && { Authorization: `Bearer ${sentToken}` }),
      },
      body: upload ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
      // The Bearer token is the only sign-in: a leftover cookie must not override it.
      credentials: "omit",
      signal: abort.signal,
    });
    text = await response.text();
  } catch {
    throw new ApiError("Cannot reach the server. Check your connection and try again.", 0);
  } finally {
    clearTimeout(timer);
  }

  let data: { message?: string | string[]; error?: string } | null = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError("The server did not answer like a BioTrack server. Check the server address.", response.status);
  }

  if (!response.ok) {
    // Only for the session that made this call: a late answer must not end a newer sign-in.
    if (response.status === 401 && sentToken && sentToken === token) onSignedOut?.();
    const message = Array.isArray(data?.message) ? data.message.join("\n") : data?.message;
    throw new ApiError(message || data?.error || `Request failed (${response.status}).`, response.status);
  }
  return data as T;
}

/** "?a=1&b=2", leaving out empty values. */
export function query(params: Record<string, string | number | null | undefined>): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");
