/** Human-readable message from an unknown thrown value (ApiError carries the server message). */
export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}
