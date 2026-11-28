import { useEffect, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { REQUEST_TYPE_LABEL, type RequestDetail, type RequestType } from "@biometric/shared";
import { ApiError } from "@/lib/api-client";
import { errorMessage } from "@/lib/error-message";
import { requestsApi, type RequestListParams, type RequestPayload } from "../services/requests.service";

export const requestsKeys = {
  all: ["requests"] as const,
  list: (mine: boolean, p: RequestListParams) => ["requests", "list", mine, p] as const,
  detail: (id: string) => ["requests", "detail", id] as const,
  counts: ["requests", "pending-counts"] as const,
  employees: (search: string) => ["requests", "employee-options", search] as const,
};

export function useRequestList(mine: boolean, params: RequestListParams) {
  return useQuery({
    queryKey: requestsKeys.list(mine, params),
    queryFn: () => (mine ? requestsApi.listMine(params) : requestsApi.list(params)),
    placeholderData: keepPreviousData,
  });
}

export function useRequestDetail(id: string | null, mine: boolean) {
  return useQuery({
    queryKey: requestsKeys.detail(id ?? ""),
    queryFn: () => requestsApi.get(id as string, mine),
    enabled: Boolean(id),
  });
}

/** Pending requests per type the person can handle (tab and sidebar badges). */
export function usePendingCounts(enabled: boolean) {
  return useQuery({ queryKey: requestsKeys.counts, queryFn: requestsApi.pendingCounts, enabled, refetchInterval: 60_000 });
}

/** Server-side employee search for the Add form (only people in the approver's scope). */
export function useRequestEmployeeSearch(enabled: boolean, limit?: number) {
  const [text, setText] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  const query = useQuery({
    queryKey: [...requestsKeys.employees(debounced), limit ?? 0],
    queryFn: () => requestsApi.employeeOptions(debounced, limit),
    enabled,
    staleTime: 30_000,
  });
  return { results: query.data ?? [], isLoading: query.isFetching, onSearchChange: setText };
}

const DONE: Record<"approve" | "reject" | "revoke", string> = {
  approve: "approved",
  reject: "rejected",
  revoke: "revoked",
};

/** Add, approve, reject and revoke. Each refreshes the lists and badge counts. */
export function useRequestMutations(mine: boolean) {
  const queryClient = useQueryClient();
  const refresh = (detail?: RequestDetail) => {
    if (detail) queryClient.setQueryData(requestsKeys.detail(detail.id), detail);
    queryClient.invalidateQueries({ queryKey: ["requests", "list"] });
    queryClient.invalidateQueries({ queryKey: requestsKeys.counts });
  };

  const create = useMutation({
    mutationFn: (payload: RequestPayload) => requestsApi.create(payload, mine),
    onSuccess: (detail) => {
      refresh(detail);
      const label = REQUEST_TYPE_LABEL[detail.type as RequestType];
      toast.success(detail.status === "APPROVED" ? `${label} added and approved.` : `${label} sent for approval.`);
    },
    onError: (err) => toast.error(errorMessage(err, "Could not add the request.")),
  });

  /** Same request for several people (Employee Leave); one summary toast instead of one per person. */
  const createMany = useMutation({
    mutationFn: async (payloads: RequestPayload[]) => {
      const results = await Promise.allSettled(payloads.map((p) => requestsApi.create(p, mine)));
      const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
      return { added: results.length - failed.length, failed: failed.map((f) => f.reason) };
    },
    onSuccess: ({ added, failed }) => {
      refresh();
      if (added > 0) toast.success(added === 1 ? "Leave added." : `Leave added for ${added} people.`);
      if (failed.length > 0) {
        toast.error(`${failed.length} could not be added: ${errorMessage(failed[0], "Could not add the request.")}`);
      }
    },
  });

  const decide = useMutation({
    mutationFn: ({ id, action, note }: { id: string; action: "approve" | "reject" | "revoke"; note?: string }) =>
      requestsApi.decide(id, action, note),
    onSuccess: (detail, { action }) => {
      refresh(detail);
      toast.success(`Request ${DONE[action]}.`);
    },
    onError: (err) => {
      // Someone else decided first: show it and reload, so the list matches the server.
      if (err instanceof ApiError && err.status === 409) {
        toast.warning(err.message);
        refresh();
        return;
      }
      toast.error(errorMessage(err, "Could not update the request."));
    },
  });

  return { create, createMany, decide };
}

/** The shifts a shift change can ask for. */
export const useShiftOptions = (enabled: boolean) =>
  useQuery({ queryKey: ["requests", "shift-options"], queryFn: requestsApi.shiftOptions, enabled });
