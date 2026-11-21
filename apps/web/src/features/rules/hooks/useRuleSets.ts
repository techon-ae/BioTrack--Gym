import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import type { RuleScope, RuleSetDetail } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import type { PersonSource } from "../../shifts/hooks/useAssignments";
import {
  rulesApi,
  type CreateRuleSetPayload,
  type HolidayPayload,
  type RuleSetPayload,
} from "../services/rules.service";

export const rulesKeys = {
  all: ["rules"] as const,
  list: (scope: RuleScope) => ["rules", "list", scope] as const,
  detail: (id: string) => ["rules", "detail", id] as const,
  targets: ["rules", "targets"] as const,
  overlaps: ["rules", "group-overlaps"] as const,
};

/**
 * Where the personal rules picker searches. People who already have another personal
 * rule set are shown but cannot be picked (a person can be in only one).
 */
export function personalRulesPeople(ruleSetId: string | null): PersonSource {
  return {
    key: `rules-people-${ruleSetId ?? "new"}`,
    search: async (q) =>
      (await rulesApi.personOptions(q)).map((p) => ({
        id: p.id,
        name: p.code ? `${p.name} (${p.code})` : p.name,
        hint: p.branchName ?? undefined,
        unavailable: p.ruleSetId && p.ruleSetId !== ruleSetId ? `Already has "${p.ruleSetName}"` : undefined,
      })),
  };
}

export function useRuleSetList(scope: RuleScope) {
  return useQuery({ queryKey: rulesKeys.list(scope), queryFn: () => rulesApi.list(scope) });
}

/** Every holiday of the company with the rule set it belongs to. */
export function useAllHolidays() {
  return useQuery({ queryKey: ["rules", "holidays"], queryFn: rulesApi.holidays });
}

export function useRuleSet(id: string | null) {
  return useQuery({
    queryKey: rulesKeys.detail(id ?? ""),
    queryFn: () => rulesApi.get(id as string),
    enabled: Boolean(id),
  });
}

export function useRuleTargets(enabled = true) {
  return useQuery({ queryKey: rulesKeys.targets, queryFn: rulesApi.targets, enabled, staleTime: 30_000 });
}

export function useGroupOverlaps(enabled: boolean) {
  return useQuery({ queryKey: rulesKeys.overlaps, queryFn: rulesApi.groupOverlaps, enabled });
}

/** Every write on the Rules page. Each one refreshes the lists it can change. */
export function useRuleSetMutations() {
  const queryClient = useQueryClient();

  /** Lists, pickers and overlaps depend on names, departments and on/off state. */
  const refreshLists = () => {
    queryClient.invalidateQueries({ queryKey: ["rules", "list"] });
    queryClient.invalidateQueries({ queryKey: rulesKeys.targets });
    queryClient.invalidateQueries({ queryKey: rulesKeys.overlaps });
    // The personal rules picker shows who already has personal rules.
    queryClient.invalidateQueries({ queryKey: ["people-search"] });
  };
  const storeDetail = (detail: RuleSetDetail) => queryClient.setQueryData(rulesKeys.detail(detail.id), detail);
  const onError = (fallback: string) => (err: unknown) => toast.error(errorMessage(err, fallback));

  const save = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: RuleSetPayload }) => rulesApi.update(id, payload),
    onSuccess: (detail) => {
      storeDetail(detail);
      refreshLists();
      toast.success(`${detail.name} saved.`);
    },
    onError: onError("Could not save the rule set."),
  });

  const create = useMutation({
    mutationFn: (payload: CreateRuleSetPayload) => rulesApi.create(payload),
    onSuccess: (detail) => {
      storeDetail(detail);
      refreshLists();
      toast.success(`${detail.name} added.`);
    },
    onError: onError("Could not add the rule set."),
  });

  const setActive = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => rulesApi.setActive(id, isActive),
    onSuccess: (res, { id }) => {
      queryClient.setQueryData<RuleSetDetail>(rulesKeys.detail(id), (d) => (d ? { ...d, isActive: res.isActive } : d));
      refreshLists();
      toast.success(res.message);
    },
    onError: onError("Could not switch the rule set."),
  });

  const remove = useMutation({
    mutationFn: (id: string) => rulesApi.remove(id),
    onSuccess: (res) => {
      queryClient.removeQueries({ queryKey: rulesKeys.detail(res.id) });
      refreshLists();
      toast.success(res.message);
    },
    onError: onError("Could not delete the rule set."),
  });

  /** Holidays save at once. Only the holiday list of the open rule set changes. */
  const refreshHolidays = (ruleSetId: string) => {
    queryClient.invalidateQueries({ queryKey: rulesKeys.detail(ruleSetId) });
    queryClient.invalidateQueries({ queryKey: ["rules", "list"] });
    queryClient.invalidateQueries({ queryKey: ["rules", "holidays"] });
  };

  const addHoliday = useMutation({
    mutationFn: ({ ruleSetId, payload }: { ruleSetId: string; payload: HolidayPayload }) =>
      rulesApi.addHoliday(ruleSetId, payload),
    onSuccess: (h, { ruleSetId }) => {
      refreshHolidays(ruleSetId);
      toast.success(`${h.name} added.`);
    },
    onError: onError("Could not add the holiday."),
  });

  const updateHoliday = useMutation({
    mutationFn: ({ ruleSetId, holidayId, payload }: { ruleSetId: string; holidayId: string; payload: HolidayPayload }) =>
      rulesApi.updateHoliday(ruleSetId, holidayId, payload),
    onSuccess: (h, { ruleSetId }) => {
      refreshHolidays(ruleSetId);
      toast.success(`${h.name} saved.`);
    },
    onError: onError("Could not save the holiday."),
  });

  const removeHoliday = useMutation({
    mutationFn: ({ ruleSetId, holidayId }: { ruleSetId: string; holidayId: string }) =>
      rulesApi.removeHoliday(ruleSetId, holidayId),
    onSuccess: (res, { ruleSetId }) => {
      refreshHolidays(ruleSetId);
      toast.success(res.message);
    },
    onError: onError("Could not remove the holiday."),
  });

  return { save, create, remove, setActive, addHoliday, updateHoliday, removeHoliday };
}
