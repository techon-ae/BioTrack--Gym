import { useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useDebouncedValue } from "./useDebouncedValue";

/** Rows a dropdown asks the server for at a time. */
export const OPTION_PAGE_SIZE = 20;

/**
 * Server-paged options for a `Combobox`: the first page for what was typed, and the next page each time
 * the list is scrolled to its end. A page shorter than `OPTION_PAGE_SIZE` is the last one.
 */
export function usePagedOptions<T>(
  key: readonly unknown[],
  fetchPage: (search: string, page: number, pageSize: number) => Promise<T[]>,
  options: { enabled?: boolean } = {}
) {
  const [text, setText] = useState("");
  const search = useDebouncedValue(text.trim());
  const query = useInfiniteQuery({
    queryKey: [...key, search],
    queryFn: ({ pageParam }) => fetchPage(search, pageParam, OPTION_PAGE_SIZE),
    initialPageParam: 1,
    getNextPageParam: (last, all) => (last.length >= OPTION_PAGE_SIZE ? all.length + 1 : undefined),
    enabled: options.enabled ?? true,
    staleTime: 30_000,
  });
  const items = useMemo(() => query.data?.pages.flat() ?? [], [query.data]);
  return {
    items,
    isLoading: query.isFetching && !query.isFetchingNextPage,
    isLoadingMore: query.isFetchingNextPage,
    hasMore: Boolean(query.hasNextPage),
    loadMore: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
    },
    onSearchChange: setText,
  };
}
