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

  const url = endpoint.startsWith("http")
    ? endpoint
    : `${API_BASE_URL}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;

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
