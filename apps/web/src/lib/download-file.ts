import { API_BASE_URL, ApiError } from "./api-client";

/** Saves a file the API sends (a template, for example) under the given name. */
export async function downloadFile(path: string, fileName: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}${path}`, { credentials: "include" });
  if (!res.ok) throw new ApiError("Could not download the file.", res.status);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
