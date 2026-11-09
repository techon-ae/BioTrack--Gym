import React from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EmptyState,
  RefreshCw,
  Skeleton,
} from "@biometric/ui";
import type { MessageDetail } from "../services/messages.service";
import {
  DeliveryStatusBadge,
  MessageKindBadge,
  MessageStatusBadge,
  formatDateTime,
  formatDuration,
} from "./MessageBadges";
import { MessageTargetList } from "./MessageTargetList";

interface MessageDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  message: MessageDetail | null;
  isLoading: boolean;
  /** May resend failed deliveries (broadcasts create right). */
  canRetry: boolean;
  onRetry: (deviceId: string) => void;
  isRetrying: boolean;
}

/** Read-only detail: the message, who it targets and the delivery status per device. */
export const MessageDetailModal: React.FC<MessageDetailModalProps> = ({
  open,
  onOpenChange,
  message,
  isLoading,
  canRetry,
  onRetry,
  isRetrying,
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent dark={false} className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Message Details</DialogTitle>
        <DialogDescription>Delivery status for each device.</DialogDescription>
      </DialogHeader>

      {isLoading || !message ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <div className="space-y-4 pt-2">
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2">
            <div className="flex items-center gap-2">
              <MessageKindBadge kind={message.kind} />
              <MessageStatusBadge status={message.status} />
            </div>
            <p className="text-sm text-slate-900 whitespace-pre-wrap">{message.content}</p>
            <p className="text-xs text-slate-500">
              {formatDateTime(message.startsAt)} to {formatDateTime(message.endsAt)} (
              {formatDuration(message.durationMinutes)})
            </p>
            <MessageTargetList targets={message.targets} />
          </div>

          {message.deliveries.length === 0 ? (
            <EmptyState title="No deliveries" description="This message has no device deliveries." />
          ) : (
            <div className="rounded-lg border border-slate-200 divide-y divide-slate-100">
              {message.deliveries.map((d) => (
                <div key={d.deviceId} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{d.deviceName}</p>
                    <p className="text-xs text-slate-500">
                      {d.branchName}
                      {d.sentAt && ` · sent ${formatDateTime(d.sentAt)}`}
                    </p>
                    {d.error && <p className="text-xs text-rose-600 mt-0.5">{d.error}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {canRetry && d.status === "FAILED" && message.status !== "EXPIRED" && (
                      <Button
                        variant="outline"
                        size="sm"
                        isLoading={isRetrying}
                        onClick={() => onRetry(d.deviceId)}
                        className="flex items-center gap-1"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Retry
                      </Button>
                    )}
                    <DeliveryStatusBadge status={d.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </DialogContent>
  </Dialog>
);
