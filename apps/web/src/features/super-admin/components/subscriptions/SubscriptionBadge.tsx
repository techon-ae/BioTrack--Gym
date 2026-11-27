import React from "react";
import { StatusBadge } from "@biometric/ui";
import { SUBSCRIPTION_STATUS_LABEL, subscriptionStatus, type SubscriptionDates, type SubscriptionStatus } from "@biometric/shared";
import { localToday } from "@/lib/local-date";

/** The shared badge colours these by name. */
const TONE: Record<SubscriptionStatus, string> = {
  UPCOMING: "INFO",
  ACTIVE: "ACTIVE",
  EXPIRING: "PENDING",
  EXPIRED: "TERMINATED",
  CANCELLED: "INACTIVE",
};

export const SubscriptionBadge: React.FC<{ subscription: SubscriptionDates }> = ({ subscription }) => {
  const status = subscriptionStatus(subscription, localToday());
  return <StatusBadge status={TONE[status]} label={SUBSCRIPTION_STATUS_LABEL[status]} />;
};
