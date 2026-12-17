import React from "react";
import { Badge, type BadgeProps } from "./badge";
import { uiText } from "./ui-text";

type Tone = NonNullable<BadgeProps["variant"]>;

/**
 * One place that decides which colour a status gets: green = good, amber = waiting,
 * red = problem, blue = information. Keys are upper-case; anything unknown is neutral.
 */
const TONES: Record<string, Tone> = {
  // green
  PRESENT: "success",
  SYNCED: "success",
  ONLINE: "success",
  ACTIVE: "success",
  APPROVED: "success",
  SENT: "success",
  DONE: "success",
  // amber
  LATE: "warning",
  PENDING: "warning",
  HALF_DAY: "warning",
  INCOMPLETE: "warning",
  INACTIVE: "warning",
  TRIAL: "warning",
  // red
  ABSENT: "danger",
  OFFLINE: "danger",
  FAILED: "danger",
  REJECTED: "danger",
  TERMINATED: "danger",
  SUSPENDED: "danger",
  CANCELLED: "danger",
  EXPIRED: "danger",
  STOPPED: "danger",
  // blue
  LEAVE: "info",
  HOLIDAY: "info",
  WEEKEND: "info",
  INFO: "info",
  REVOKED: "info",
};

const toKey = (status: string) => status.trim().toUpperCase().replace(/[\s-]+/g, "_");

/** "HALF_DAY" -> "Half day" */
const toLabel = (status: string) => {
  const text = status.trim().replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export interface StatusBadgeProps extends Omit<BadgeProps, "variant" | "children"> {
  status: string;
  /** Text to show instead of the status itself. */
  label?: React.ReactNode;
  /** Force a colour (for statuses this component does not know). */
  tone?: Tone;
}

/** A status as a soft pill: pale background, coloured text, thin border. */
export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label, tone, ...props }) => (
  <Badge variant={tone ?? TONES[toKey(status)] ?? "neutral"} {...props}>
    {label ?? uiText(toLabel(status))}
  </Badge>
);
