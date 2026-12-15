import { pgEnum } from "drizzle-orm/pg-core";

// BioTrack Gym enums (phase 2).

/** Unit of a plan's length: a plan lasts `duration_value` of these. */
export const durationUnitEnum = pgEnum("duration_unit", ["DAY", "WEEK", "MONTH", "YEAR"]);

/** Where a member's subscription stands. STOPPED = frozen for now, it can be activated again. */
export const subscriptionStatusEnum = pgEnum("subscription_status", [
  "PENDING",
  "ACTIVE",
  "STOPPED",
  "EXPIRED",
  "CANCELLED",
]);

/** One line of a subscription's history. */
export const subscriptionEventEnum = pgEnum("subscription_event", [
  "CREATED",
  "STOPPED",
  "ACTIVATED",
  "RENEWED",
  "CANCELLED",
  "EXPIRED",
]);

/** Anti-passback side of a door: entering (IN), leaving (OUT), or not checked (NONE). */
export const doorAntiPassbackEnum = pgEnum("door_anti_passback", ["NONE", "IN", "OUT"]);

export const discountTypeEnum = pgEnum("discount_type", ["PERCENT", "AMOUNT"]);

/** What a discount may be given on. */
export const discountScopeEnum = pgEnum("discount_scope", ["ALL", "SUBSCRIPTION", "PRODUCT"]);

export const paymentMethodKindEnum = pgEnum("payment_method_kind", [
  "CASH",
  "CARD",
  "BANK_TRANSFER",
  "ONLINE",
  "CHEQUE",
  "OTHER",
]);

export const invoiceKindEnum = pgEnum("invoice_kind", ["SALE", "PURCHASE", "OPENING_STOCK"]);

/** DRAFT can change; POSTED has moved stock and is fixed; VOID is cancelled (its stock moved back). */
export const invoiceStatusEnum = pgEnum("invoice_status", ["DRAFT", "POSTED", "VOID"]);

export const stockMovementKindEnum = pgEnum("stock_movement_kind", [
  "OPENING",
  "PURCHASE",
  "SALE",
  "ADJUSTMENT",
  "VOID",
]);
