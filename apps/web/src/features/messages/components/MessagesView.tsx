import React, { useMemo } from "react";
import {
  AlertTriangle,
  Button,
  DataTable,
  Eye,
  Megaphone,
  MessageSquare,
  Radio,
  StatCard,
  Trash2,
  type ColumnDef,
} from "@biometric/ui";
import type { MessageItem, MessageSummary } from "../services/messages.service";
import {
  DeliverySummary,
  MessageKindBadge,
  MessageStatusBadge,
  formatDateTime,
  formatDuration,
} from "./MessageBadges";
import { MessageTargetList } from "./MessageTargetList";

interface MessagesViewProps {
  /** The current page of messages. */
  messages: MessageItem[];
  /** Totals across all pages; undefined until the first load. */
  summary?: MessageSummary;
  pagination: { page: number; pageSize: number; total: number; onPageChange: (page: number) => void };
  isLoading?: boolean;
  /** May delete messages (broadcasts delete right); hides the Delete button otherwise. */
  canDelete: boolean;
  onView: (message: MessageItem) => void;
  onDelete: (message: MessageItem) => void;
}

/**
 * Broadcasts screen: summary tiles and the paginated message table.
 * The page title and the New Message button are rendered by the dashboard shell.
 */
export const MessagesView: React.FC<MessagesViewProps> = ({
  messages,
  summary,
  pagination,
  isLoading,
  canDelete,
  onView,
  onDelete,
}) => {
  const columns = useMemo<ColumnDef<MessageItem>[]>(
    () => [
      {
        accessorKey: "content",
        header: "Message",
        cell: ({ row }) => (
          <div className="max-w-xs space-y-1">
            <MessageKindBadge kind={row.original.kind} />
            <p className="text-sm text-slate-900 line-clamp-2">{row.original.content}</p>
          </div>
        ),
      },
      {
        id: "audience",
        header: "Audience",
        cell: ({ row }) => <MessageTargetList targets={row.original.targets} max={3} />,
      },
      {
        id: "window",
        header: "Shown",
        cell: ({ row }) => (
          <div className="text-xs text-slate-600">
            <span className="block">{formatDateTime(row.original.startsAt)}</span>
            <span className="block text-slate-400">
              for {formatDuration(row.original.durationMinutes)}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <MessageStatusBadge status={row.original.status} />,
      },
      {
        id: "delivery",
        header: "Delivery",
        cell: ({ row }) => <DeliverySummary delivery={row.original.delivery} />,
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              title="View delivery details"
              aria-label="View delivery details"
              onClick={() => onView(row.original)}
            >
              <Eye className="w-3.5 h-3.5" />
            </Button>
            {canDelete && (
              <Button
                variant="outline"
                size="sm"
                title="Delete message"
                aria-label="Delete message"
                className="text-rose-600 hover:bg-rose-50"
                onClick={() => onDelete(row.original)}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        ),
      },
    ],
    [canDelete, onView, onDelete]
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Messages" value={summary?.total ?? 0} icon={MessageSquare} />
        <StatCard
          label="Showing Now"
          value={summary?.active ?? 0}
          icon={Radio}
          tone="bg-emerald-50 text-emerald-600"
        />
        <StatCard
          label="Pending Deliveries"
          value={summary?.pendingDeliveries ?? 0}
          hint="Waiting for a device to pick them up"
          icon={Megaphone}
          tone="bg-amber-50 text-amber-600"
        />
        <StatCard
          label="Failed Deliveries"
          value={summary?.failedDeliveries ?? 0}
          icon={AlertTriangle}
          tone="bg-rose-50 text-rose-600"
        />
      </div>

      <DataTable
        columns={columns}
        data={messages}
        pageSize={pagination.pageSize}
        serverPagination={pagination}
        emptyMessage={isLoading ? "Loading messages..." : "No messages have been sent yet."}
      />
    </div>
  );
};
