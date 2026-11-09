import React from "react";
import { Badge } from "@biometric/ui";
import type {
  DeliveryCounts,
  DeliveryStatus,
  MessageKind,
  MessageStatus,
} from "../services/messages.service";

type BadgeVariant = "success" | "warning" | "danger" | "info" | "neutral" | "purple";

const KIND_LABEL: Record<MessageKind, string> = { PRIVATE: "Private", PUBLIC: "Public" };
const KIND_VARIANT: Record<MessageKind, BadgeVariant> = { PRIVATE: "purple", PUBLIC: "info" };

const STATUS_LABEL: Record<MessageStatus, string> = {
  SCHEDULED: "Scheduled",
  ACTIVE: "Active",
  EXPIRED: "Expired",
};
const STATUS_VARIANT: Record<MessageStatus, BadgeVariant> = {
  SCHEDULED: "warning",
  ACTIVE: "success",
  EXPIRED: "neutral",
};

const DELIVERY_LABEL: Record<DeliveryStatus, string> = {
  PENDING: "Pending",
  SENT: "Sent",
  FAILED: "Failed",
};
const DELIVERY_VARIANT: Record<DeliveryStatus, BadgeVariant> = {
  PENDING: "warning",
  SENT: "success",
  FAILED: "danger",
};

/** Private or Public chip. */
export const MessageKindBadge: React.FC<{ kind: MessageKind }> = ({ kind }) => (
  <Badge variant={KIND_VARIANT[kind]} size="sm">
    {KIND_LABEL[kind]}
  </Badge>
);

/** Lifecycle of the message itself: scheduled, showing now, or expired. */
export const MessageStatusBadge: React.FC<{ status: MessageStatus }> = ({ status }) => (
  <Badge variant={STATUS_VARIANT[status]}>{STATUS_LABEL[status]}</Badge>
);

/** State of the delivery to one device: pending, sent or failed. */
export const DeliveryStatusBadge: React.FC<{ status: DeliveryStatus }> = ({ status }) => (
  <Badge variant={DELIVERY_VARIANT[status]}>{DELIVERY_LABEL[status]}</Badge>
);

/** "3 of 5 sent" with failed and pending counts when there are any. */
export const DeliverySummary: React.FC<{ delivery: DeliveryCounts }> = ({ delivery }) => (
  <div className="text-xs text-slate-600 space-y-0.5">
    <span className="font-semibold text-slate-900">
      {delivery.sent} of {delivery.total} sent
    </span>
    {(delivery.pending > 0 || delivery.failed > 0) && (
      <span className="block text-slate-500">
        {delivery.pending > 0 && `${delivery.pending} pending`}
        {delivery.pending > 0 && delivery.failed > 0 && " · "}
        {delivery.failed > 0 && (
          <span className="text-rose-600">{delivery.failed} failed</span>
        )}
      </span>
    )}
  </div>
);

/** Local date and time, or a dash when missing. */
export const formatDateTime = (iso: string | null | undefined): string =>
  iso ? new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "—";

/** Minutes as the largest whole unit: days, hours, then minutes. */
export const formatDuration = (minutes: number): string => {
  if (minutes % 1440 === 0) return `${minutes / 1440} day${minutes === 1440 ? "" : "s"}`;
  if (minutes % 60 === 0) return `${minutes / 60} hour${minutes === 60 ? "" : "s"}`;
  return `${minutes} min`;
};
