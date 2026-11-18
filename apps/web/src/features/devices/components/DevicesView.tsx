import { useNow } from "@/lib/useNow";
import React, { useMemo, useState } from "react";
import { Cpu, Edit3, KeyRound, Trash2 } from "lucide-react";
import { Badge, DataTable, FilterBar, FilterSelect, RowMenu, SearchField, StatCard, StatusBadge, Wifi, type ColumnDef, type RowMenuItem, formatInstantDateTime } from "@biometric/ui";
import type { DeviceItem, DeviceType } from "../services/devices.service";

export const DEVICE_TYPE_LABEL: Record<DeviceType, string> = {
  REGISTRATION: "Registration",
  ATTENDANCE: "Attendance",
  BOTH: "Registration & Attendance",
};

// A device counts as online if it has been seen within this window.
const ONLINE_WINDOW_MS = 100 * 1000;

export function getConnectionStatus(
  lastSeenAt?: string | null,
  /** What the live stream says (true = connected now); undefined = unknown, judge by last seen. */
  liveOnline?: boolean | null
): {
  label: string;
  variant: "success" | "danger" | "neutral";
  dot: string;
} {
  if (liveOnline === true) return { label: "Online", variant: "success", dot: "bg-emerald-500 animate-pulse" };
  if (!lastSeenAt) return { label: "Never connected", variant: "neutral", dot: "bg-slate-400" };
  if (liveOnline === false) return { label: "Offline", variant: "danger", dot: "bg-rose-500" };
  const age = Date.now() - new Date(lastSeenAt).getTime();
  return age <= ONLINE_WINDOW_MS
    ? { label: "Online", variant: "success", dot: "bg-emerald-500 animate-pulse" }
    : { label: "Offline", variant: "danger", dot: "bg-rose-500" };
}

interface DevicesViewProps {
  devices: DeviceItem[];
  canUpdate: boolean;
  canDelete: boolean;
  isLoading?: boolean;
  onEdit: (device: DeviceItem) => void;
  onDelete: (device: DeviceItem) => void;
  onRotateSecret: (device: DeviceItem) => void;
}

export const DevicesView: React.FC<DevicesViewProps> = ({ devices, canUpdate, canDelete, isLoading, onEdit, onDelete, onRotateSecret }) => {
  useNow(10_000);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const columns = useMemo<ColumnDef<DeviceItem>[]>(() => {
    const base: ColumnDef<DeviceItem>[] = [
      {
        accessorKey: "name",
        header: "Device",
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <Cpu className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <span className="block truncate text-[13px] font-medium text-ink">{row.original.name}</span>
              <span className="block font-mono text-[11px] text-ink-3">S/N {row.original.serialNumber}</span>
            </div>
          </div>
        ),
      },
      {
        accessorKey: "ipAddress",
        header: "IP address",
        cell: ({ row }) => <span className="font-mono text-[13px] text-ink-2">{row.original.ipAddress || "Not set"}</span>,
      },
      { accessorKey: "branchName", header: "Branch", cell: ({ row }) => <span className="text-[13px] text-ink">{row.original.branchName}</span> },
      {
        accessorKey: "deviceType",
        header: "Type",
        cell: ({ row }) => <Badge variant="neutral">{DEVICE_TYPE_LABEL[row.original.deviceType]}</Badge>,
      },
      {
        id: "connection",
        header: "Connection",
        cell: ({ row }) => {
          const device = row.original;
          const status = getConnectionStatus(device.lastSeenAt, device.liveOnline);
          return (
            <div title={device.lastSeenAt ? `Last seen ${formatInstantDateTime(device.lastSeenAt, { seconds: true })}` : "No heartbeat received yet"}>
              <StatusBadge status={status.label === "Never connected" ? "PENDING" : status.label} label={status.label} />
              <span className="mt-0.5 block text-[11px] text-ink-3">{device.connectionMode === "PULL" ? "Server reads the device" : "Device sends punches"}</span>
              {device.lastSyncError && (
                <span className="mt-0.5 block max-w-[200px] truncate text-[11px] text-bad" title={device.lastSyncError}>
                  {device.lastSyncError}
                </span>
              )}
            </div>
          );
        },
      },
    ];
    if (!canUpdate && !canDelete) return base;
    return [
      ...base,
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => {
          const device = row.original;
          const items: RowMenuItem[] = [
            ...(canUpdate
              ? [
                  { label: "Edit device", icon: Edit3, onSelect: () => onEdit(device) },
                  // Only a device pushing to the JSON endpoint signs in with a secret.
                  ...(device.protocol === "GENERIC_JSON"
                    ? [{ label: "Issue a new secret", icon: KeyRound, onSelect: () => onRotateSecret(device) }]
                    : []),
                ]
              : []),
            ...(canDelete ? [{ label: "Delete device", icon: Trash2, tone: "danger" as const, separated: canUpdate, onSelect: () => onDelete(device) }] : []),
          ];
          return (
            <div className="flex justify-end">
              <RowMenu items={items} label={`Actions for ${device.name}`} />
            </div>
          );
        },
      },
    ];
  }, [canUpdate, canDelete, onEdit, onDelete, onRotateSecret]);

  const online = devices.filter((d) => getConnectionStatus(d.lastSeenAt, d.liveOnline).label === "Online").length;
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return devices.filter((d) => {
      const state = getConnectionStatus(d.lastSeenAt, d.liveOnline).label;
      const matchesStatus = statusFilter === "ALL" || (statusFilter === "ONLINE" ? state === "Online" : state !== "Online");
      const matchesSearch = !q || [d.name, d.serialNumber, d.ipAddress ?? "", d.branchName].some((v) => v.toLowerCase().includes(q));
      return matchesStatus && matchesSearch;
    });
  }, [devices, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Total devices" value={devices.length} icon={Cpu} />
        <StatCard
          label="Online now"
          value={
            <>
              {online}
              <span className="text-base font-medium text-ink-3"> / {devices.length}</span>
            </>
          }
          hint="Seen in the last 5 minutes"
          icon={Wifi}
          tone="bg-ok-soft text-ok"
        />
        <StatCard
          label="Offline"
          value={devices.length - online}
          hint="Not seen for more than 5 minutes"
          icon={Cpu}
          tone="bg-bad-soft text-bad"
        />
      </div>

      <FilterBar right={<SearchField value={search} onValueChange={setSearch} placeholder="Search devices..." />}>
        <FilterSelect label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="ALL">All statuses</option>
          <option value="ONLINE">Online</option>
          <option value="OFFLINE">Offline</option>
        </FilterSelect>
      </FilterBar>

      <DataTable
        columns={columns}
        data={visible}
        pageSize={10}
        emptyMessage={isLoading ? "Loading devices..." : "No devices registered under this organization yet."}
      />
    </div>
  );
};
