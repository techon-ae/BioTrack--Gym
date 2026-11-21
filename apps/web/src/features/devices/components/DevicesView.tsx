import { useNow } from "@/lib/useNow";
import React, { useMemo, useState } from "react";
import { AlertCircle, Cpu, Edit3, KeyRound, Trash2 } from "lucide-react";
import { DataTable, FilterBar, Popover, PopoverContent, PopoverTrigger, FilterSelect, RowMenu, SearchField, StatCard, StatusBadge, Wifi, type ColumnDef, type RowMenuItem, formatInstantDateTime } from "@biometric/ui";
import type { DeviceItem } from "../services/devices.service";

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
            </div>
          </div>
        ),
      },
      {
        accessorKey: "serialNumber",
        header: "Serial number",
        cell: ({ row }) => <span className="font-mono text-[13px] text-ink-2">{row.original.serialNumber}</span>,
      },
      { accessorKey: "branchName", header: "Branch", cell: ({ row }) => <span className="text-[13px] text-ink">{row.original.branchName}</span> },
      {
        id: "connection",
        header: "Connection",
        cell: ({ row }) => {
          const device = row.original;
          const status = getConnectionStatus(device.lastSeenAt, device.liveOnline);
          return (
            <div title={device.lastSeenAt ? `Last seen ${formatInstantDateTime(device.lastSeenAt, { seconds: true })}` : "No heartbeat received yet"}>
              <StatusBadge status={status.label === "Never connected" ? "PENDING" : status.label} label={status.label} />
              {(device.lastSyncError || status.label !== "Online") && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button type="button" className="mt-0.5 flex max-w-[220px] items-center gap-1 text-left text-[11px] font-medium text-bad hover:underline">
                      <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{status.label === "Online" ? "See the problem" : "Why is it not connecting?"}</span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-80 space-y-2 text-xs">
                    <p className="text-sm font-semibold text-ink">{device.name}</p>
                    <p className="text-ink-2">
                      {device.lastSeenAt ? `Last heard from it ${formatInstantDateTime(device.lastSeenAt, { seconds: true })}.` : "It has never connected."}
                    </p>
                    {device.lastSyncError ? (
                      <p className="break-words rounded-lg bg-bad-soft p-2 font-mono text-[11px] text-bad">{device.lastSyncError}</p>
                    ) : (
                      <p className="text-ink-2">The server recorded no error: the terminal simply is not sending.</p>
                    )}
                    {device.connectionMode === "PULL" ? (
                      <p className="text-ink-2">
                        The server tries to reach this terminal at its IP address. A server in the cloud cannot reach a private address like 192.168.x.x. Edit the device, choose "Device sends to server" and point the terminal at the server instead.
                      </p>
                    ) : (
                      <ul className="list-disc space-y-1 pl-4 text-ink-2">
                        <li>Check the terminal has power and a network cable or Wi-Fi.</li>
                        <li>Check its server settings (domain, port 80, heartbeat) match the setup steps in Edit device.</li>
                        <li>After the server restarts or is updated, restart the terminal. Some terminals stop sending until restarted.</li>
                      </ul>
                    )}
                  </PopoverContent>
                </Popover>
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
