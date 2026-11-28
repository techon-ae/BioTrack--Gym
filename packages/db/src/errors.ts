/**
 * Drizzle wraps a failed query in an error whose message is the whole statement with its values (which
 * can include password hashes and personal details). The database's own error is its `cause`.
 */
export function databaseCause(err: unknown): unknown {
  const wrapped = err as { query?: unknown; cause?: unknown } | null;
  return wrapped && typeof wrapped.query === "string" && wrapped.cause instanceof Error ? wrapped.cause : err;
}

/** What went wrong, safe to log, save or show: never the statement or its values. */
export function errorText(err: unknown): string {
  const cause = databaseCause(err);
  return cause instanceof Error ? cause.message : String(cause);
}
