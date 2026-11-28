import { apiClient } from "@/lib/api-client";
import type {
  GroupOverlapsResult,
  HolidayAppliesTo,
  HolidayItem,
  HolidayListItem,
  RulePersonOption,
  RuleScope,
  RuleSetDetail,
  RuleSetSettings,
  RuleSetSummary,
  RuleTargets,
} from "@biometric/shared";

/** What a save sends: the full settings, the name, and the departments (department sets) or people (personal sets). */
export type RuleSetPayload = RuleSetSettings & { name: string; departmentIds?: string[]; employeeIds?: string[] };

/** Rule set levels an admin can add (Global comes with the company). */
export type AddableScope = "DEPARTMENT" | "GROUP" | "EMPLOYEE";

export type CreateRuleSetPayload = RuleSetPayload & {
  scope: AddableScope;
  employeeGroupId?: string;
};

export type HolidayPayload = Pick<HolidayItem, "name" | "startDate" | "endDate"> & {
  appliesTo: HolidayAppliesTo;
  /** Department, group or employee ids; empty for everyone. */
  targetIds: string[];
};

type Msg = { message: string };
const json = (data: unknown) => JSON.stringify(data);

export const rulesApi = {
  holidays: () => apiClient<HolidayListItem[]>("/rules/holidays"),
  list: (scope?: RuleScope) => apiClient<RuleSetSummary[]>(scope ? `/rules?scope=${scope}` : "/rules"),
  get: (id: string) => apiClient<RuleSetDetail>(`/rules/${id}`),
  targets: () => apiClient<RuleTargets>("/rules/targets"),
  groupOverlaps: () => apiClient<GroupOverlapsResult>("/rules/group-overlaps"),
  personOptions: (search: string, limit?: number) =>
    apiClient<RulePersonOption[]>(`/rules/employee-options?search=${encodeURIComponent(search)}${limit ? `&limit=${limit}` : ""}`),
  create: (d: CreateRuleSetPayload) => apiClient<RuleSetDetail>("/rules", { method: "POST", body: json(d) }),
  update: (id: string, d: RuleSetPayload) =>
    apiClient<RuleSetDetail>(`/rules/${id}`, { method: "PATCH", body: json(d) }),
  remove: (id: string) => apiClient<Msg & { id: string }>(`/rules/${id}`, { method: "DELETE" }),
  setActive: (id: string, isActive: boolean) =>
    apiClient<Msg & { isActive: boolean }>(`/rules/${id}/active`, { method: "PATCH", body: json({ isActive }) }),
  addHoliday: (d: HolidayPayload) => apiClient<HolidayItem>("/rules/holidays", { method: "POST", body: json(d) }),
  updateHoliday: (holidayId: string, d: HolidayPayload) =>
    apiClient<HolidayItem>(`/rules/holidays/${holidayId}`, { method: "PATCH", body: json(d) }),
  removeHoliday: (holidayId: string) => apiClient<Msg>(`/rules/holidays/${holidayId}`, { method: "DELETE" }),
};
