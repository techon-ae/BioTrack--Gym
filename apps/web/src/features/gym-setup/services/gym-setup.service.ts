import { apiClient } from "@/lib/api-client";
import type { DiscountScope, DiscountType, DurationUnit, PaymentMethodKind } from "@biometric/shared";

export interface PlanCategoryItem {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  plansCount: number;
}

export interface TrainerItem {
  id: string;
  name: string;
  mobile: string | null;
  email: string | null;
  branchId: string | null;
  branchName: string | null;
  notes: string | null;
  isActive: boolean;
  membershipsCount: number;
}

export type TrainerInput = Pick<TrainerItem, "name" | "mobile" | "email" | "branchId" | "notes" | "isActive">;

export interface PlanItem {
  id: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  categoryName: string | null;
  branchId: string | null;
  branchName: string | null;
  durationValue: number;
  durationUnit: DurationUnit;
  price: string;
  visitLimit: number | null;
  maxStopDays: number;
  permittedDays: number[] | null;
  accessTimezoneId: string | null;
  accessTimezoneName: string | null;
  /** Doors the plan opens; empty = every door of its branch. */
  doorIds: string[];
  isActive: boolean;
  membershipsCount: number;
}

export interface PaymentMethodItem {
  id: string;
  name: string;
  kind: PaymentMethodKind;
  sortOrder: number;
  isActive: boolean;
  paymentsCount: number;
}

export interface DiscountItem {
  id: string;
  name: string;
  code: string | null;
  type: DiscountType;
  value: string;
  appliesTo: DiscountScope;
  validFrom: string | null;
  validUntil: string | null;
  isActive: boolean;
  usedCount: number;
}

export type PlanInput = Omit<PlanItem, "id" | "categoryName" | "branchName" | "accessTimezoneName" | "membershipsCount">;
export type PlanCategoryInput = Pick<PlanCategoryItem, "name" | "description" | "isActive">;
export type PaymentMethodInput = Pick<PaymentMethodItem, "name" | "kind" | "sortOrder" | "isActive">;
export type DiscountInput = Omit<DiscountItem, "id" | "usedCount">;

interface Saved {
  id?: string;
  message: string;
}

const send = <T>(path: string, method: "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown) =>
  apiClient<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

/** One setup list: read, add, change, delete. */
function crud<Item, Input>(path: string) {
  return {
    list: () => apiClient<Item[]>(path),
    create: (input: Input) => send<Saved>(path, "POST", input),
    update: (id: string, input: Input) => send<Saved>(`${path}/${id}`, "PUT", input),
    remove: (id: string) => send<Saved>(`${path}/${id}`, "DELETE"),
  };
}

export const gymSetupApi = {
  plans: crud<PlanItem, PlanInput>("/plans"),
  categories: crud<PlanCategoryItem, PlanCategoryInput>("/plan-categories"),
  paymentMethods: crud<PaymentMethodItem, PaymentMethodInput>("/payment-methods"),
  trainers: crud<TrainerItem, TrainerInput>("/trainers"),
  discounts: crud<DiscountItem, DiscountInput>("/discounts"),
};

export type SetupListKey = keyof typeof gymSetupApi;
