const envUrl = import.meta.env.VITE_API_URL;
export const API_BASE_URL =
  (typeof envUrl === "string" && envUrl.trim() !== ""
    ? envUrl.replace(/^["']|["']$/g, "").trim()
    : "/api");

/** Error body shape returned by the Nest API. */
interface ApiErrorBody {
  message?: string | string[];
  error?: string;
}

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

const urlOf = (endpoint: string) =>
  endpoint.startsWith("http") ? endpoint : `${API_BASE_URL}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;

/**
 * Posts JSON and reads the answer as server-sent events, calling `onEvent` for each. An answer that
 * is refused before the stream starts throws `ApiError`, like `apiClient`.
 */
export async function apiStream<T>(endpoint: string, body: unknown, signal: AbortSignal, onEvent: (event: T) => void): Promise<void> {
  let response: Response;
  try {
    response = await fetch(urlOf(endpoint), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "include",
      signal,
    });
  } catch {
    throw new ApiError("Network connection error: Unable to reach the server.", 0, null);
  }
  if (!response.ok || !response.body || !response.headers.get("content-type")?.startsWith("text/event-stream")) {
    const data = (await response.json().catch(() => null)) as ApiErrorBody | null;
    const message = Array.isArray(data?.message) ? data.message.join(", ") : data?.message;
    throw new ApiError(message || data?.error || `Request failed with status ${response.status}`, response.status, data);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    rest += decoder.decode(value, { stream: true });
    const lines = rest.split("\n");
    rest = lines.pop()!;
    for (const line of lines) {
      if (line.startsWith("data:")) onEvent(JSON.parse(line.slice(5)) as T);
    }
  }
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  // A file upload (FormData) sets its own Content-Type, with the multipart boundary.
  const isUpload = typeof FormData !== "undefined" && options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isUpload ? {} : { "Content-Type": "application/json" }),
    ...(options.headers as Record<string, string>),
  };

  const url = urlOf(endpoint);

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: "include", // Industry standard: always sends and receives HTTP-only cookies!
    });
  } catch (netErr: unknown) {
    const reason = netErr instanceof Error ? netErr.message : "";
    throw new ApiError(
      `Network connection error: Unable to reach backend API at ${url}. ${reason}`,
      0,
      null
    );
  }

  const rawText = await response.text();
  let data: (ApiErrorBody & Record<string, unknown>) | null = null;
  if (rawText && rawText.trim().length > 0) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const isHtml = rawText.trim().startsWith("<");
    // Nest validation failures return `message` as an array of strings.
    const errorMessage =
      (Array.isArray(data?.message) ? data.message.join(", ") : data?.message) ||
      data?.error ||
      (isHtml
        ? `API error (${response.status}): Server returned an HTML error page instead of JSON.`
        : response.statusText || `Request failed with status ${response.status}`);
    throw new ApiError(errorMessage, response.status, data || rawText);
  }

  // If response was 200 OK but returned an HTML document (e.g. Vite SPA index.html fallback on unknown route)
  if (data === null && rawText.trim().startsWith("<")) {
    throw new ApiError(
      `API endpoint returned HTML instead of expected JSON payload (${response.status}). Verify API server route: ${url}`,
      response.status,
      rawText
    );
  }

  return data as T;
}
