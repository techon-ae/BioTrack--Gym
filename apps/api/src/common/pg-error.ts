/** The Postgres error code (e.g. "23505" unique violation), wherever the driver put it. */
export const pgCode = (err: unknown): string | undefined => {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code ?? e?.cause?.code;
};
