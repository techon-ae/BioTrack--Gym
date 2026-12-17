/** Largest page a dropdown may ask for. */
export const OPTION_PAGE_MAX = 50;

/**
 * Paging for dropdown lists (`?page=2&pageSize=20`). With no `page` the first `fallback` rows are
 * returned, so a caller that does not page keeps its old answer.
 */
export function optionPaging(page?: string | number, pageSize?: string | number, fallback = OPTION_PAGE_MAX) {
  const size = Math.min(Math.max(Math.floor(Number(pageSize)) || fallback, 1), OPTION_PAGE_MAX);
  const number = Math.max(Math.floor(Number(page)) || 1, 1);
  return { limit: size, offset: (number - 1) * size };
}

export interface OptionPaging {
  limit: number;
  offset: number;
}
