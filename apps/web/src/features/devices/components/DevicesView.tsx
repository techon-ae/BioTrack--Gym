import { useNow } from "@/lib/useNow";
import React, { useMemo, useState } from "react";
import { AlertCircle, Cpu, Edit3, KeyRound, Trash2 } from "lucide-react";
import { Plus, RefreshCw, SlidersHorizontal } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { DeviceControlDialog } from "../../access-control/components/DeviceControlDialog";
import { BatchResultDialog } from "../../access-control/components/BatchResultDialog";
import { useAccessSettings, accessKeys } from "../../access-control/hooks/useAccessControl";
import { deviceControlApi, type BatchResult } from "../../access-control/services/access-control.service";
import { errorMessage } from "@/lib/error-message";
import { Button, Input, Switch, toast } from "@biometric/ui";
import { DataTable, FilterBar, Popover, PopoverContent, PopoverTrigger, FilterSelect, RowMenu, SearchField, StatCard, StatusBadge, Wifi, type ColumnDef, type RowMenuItem, formatInstantDateTime } from "@biometric/ui";
import { deviceStatus } from "@biometric/shared";
import type { DeviceItem } from "../services/devices.service";
import { tr } from "@/i18n";

// A device counts as online if it has been seen within this window.

export function getConnectionStatus(
  lastSeenAt?: string | null,
  /** What the live stream says (true = connected now); undefined = unknown, judge by last seen. */
  liveOnline?: boolean | null
): {
  label: string;
  variant: "success" | "danger" | "neutral";
  dot: string;
} {
  const status = deviceStatus(lastSeenAt, liveOnline);
  if (status === "ONLINE") return { label: "Online", variant: "success", dot: "bg-emerald-500 animate-pulse" };
  if (status === "NEVER") return { label: "Never connected", variant: "neutral", dot: "bg-slate-400" };
  return { label: "Offline", variant: "danger", dot: "bg-rose-500" };
}

interface DevicesViewProps {
  /** Opens the add form; left out when the person may not add. */
  onAdd?: () => void;
  devices: DeviceItem[];
  canUpdate: boolean;
  canDelete: boolean;
  isLoading?: boolean;
  onEdit: (device: DeviceItem) => void;
  onDelete: (device: DeviceItem) => void;
  onRotateSecret: (device: DeviceItem) => void;
}

export const DevicesView: React.FC<DevicesViewProps> = ({ onAdd, devices, canUpdate, canDelete, isLoading, onEdit, onDelete, onRotateSecret }) => {
  useNow(10_000);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [controlling, setControlling] = useState<DeviceItem | null>(null);
  const [syncResult, setSyncResult] = useState<BatchResult | null>(null);
  const [syncing, setSyncing] = useState(false);
  const queryClient = useQueryClient();
  const accessSettings = useAccessSettings(canUpdate);

  const syncMembers = async () => {
    setSyncing(true);
    try {
      setSyncResult(await deviceControlApi.syncMembers());
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not sync the members.")));
    } finally {
      setSyncing(false);
    }
  };

  const toggleRule = async (followsPlan: boolean) => {
    try {
      const res = await deviceControlApi.saveSettings({ followsPlan });
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: accessKeys.settings });
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not change the rule.")));
    }
  };

  const saveGrace = async (value: string) => {
    const days = Math.min(30, Math.max(0, Math.floor(Number(value))));
    if (!Number.isFinite(days) || days === accessSettings.data?.graceDays) return;
    try {
      const res = await deviceControlApi.saveSettings({ graceDays: days });
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: accessKeys.settings });
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not save the grace period.")));
    }
  };

  const columns = useMemo<ColumnDef<DeviceItem>[]>(() => {
    const base: ColumnDef<DeviceItem>[] = [
      {
        accessorKey: "name",
        header: tr("Device"),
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
        header: tr("Serial number"),
        cell: ({ row }) => <span className="font-mono text-[13px] text-ink-2">{row.original.serialNumber}</span>,
      },
      { accessorKey: "branchName", header: tr("Branch"), cell: ({ row }) => <span className="text-[13px] text-ink">{row.original.branchName}</span> },
      { id: "area", header: tr("Area"), cell: ({ row }) => <span className="text-[13px] text-ink-2">{row.original.areaName ?? ""}</span> },
      {
        id: "connection",
        header: tr("Connection"),
        cell: ({ row }) => {
          const device = row.original;
          const status = getConnectionStatus(device.lastSeenAt, device.liveOnline);
          return (
            <div title={device.lastSeenAt ? tr("Last seen {v}", { v: formatInstantDateTime(device.lastSeenAt, { seconds: true }) }) : tr("No heartbeat received yet")}>
              <StatusBadge status={status.label === "Never connected" ? "PENDING" : status.label} label={tr(status.label)} />
              {(device.lastSyncError || status.label !== "Online") && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button type="button" className="mt-0.5 flex max-w-[220px] items-center gap-1 text-start text-[11px] font-medium text-bad hover:underline">
                      <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{status.label === "Online" ? tr("See the problem") : tr("Why is it not connecting?")}</span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-80 space-y-2 text-xs">
                    <p className="text-sm font-semibold text-ink">{device.name}</p>
                    <p className="text-ink-2">
                      {device.lastSeenAt ? tr("Last heard from it {v}.", { v: formatInstantDateTime(device.lastSeenAt, { seconds: true }) }) : tr("It has never connected.")}
                    </p>
                    {device.lastSyncError ? (
                      <p className="break-words rounded-lg bg-bad-soft p-2 font-mono text-[11px] text-bad">{device.lastSyncError}</p>
                    ) : (
                      <p className="text-ink-2">{tr("The server recorded no error: the terminal simply is not sending.")}</p>
                    )}
                    {device.connectionMode === "PULL" ? (
                      <p className="text-ink-2">
                        {tr("The server tries to reach this terminal at its IP address. A server in the cloud cannot reach a private address like 192.168.x.x. Edit the device, choose \"Device sends to server\" and point the terminal at the server instead.")}
                      </p>
                    ) : (
                      <ul className="list-disc space-y-1 ps-4 text-ink-2">
                        <li>{tr("Check the terminal has power and a network cable or Wi-Fi.")}</li>
                        <li>{tr("Check its server settings (domain, port 80, heartbeat) match the setup steps in Edit device.")}</li>
                        <li>{tr("After the server restarts or is updated, restart the terminal. Some terminals stop sending until restarted.")}</li>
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
                  { label: tr("Edit device"), icon: Edit3, onSelect: () => onEdit(device) },
                  { label: tr("Control device"), icon: SlidersHorizontal, onSelect: () => setControlling(device) },
                  // Only a device pushing to the JSON endpoint signs in with a secret.
                  ...(device.protocol === "GENERIC_JSON"
                    ? [{ label: tr("Issue a new secret"), icon: KeyRound, onSelect: () => onRotateSecret(device) }]
                    : []),
                ]
              : []),
            ...(canDelete ? [{ label: tr("Delete device"), icon: Trash2, tone: "danger" as const, separated: canUpdate, onSelect: () => onDelete(device) }] : []),
          ];
          return (
            <div className="flex justify-end">
              <RowMenu items={items} label={tr("Actions for {name}", { name: device.name })} />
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
        <StatCard label={tr("Total devices")} value={devices.length} icon={Cpu} />
        <StatCard
          label={tr("Online now")}
          value={
            <>
              {online}
              <span className="text-base font-medium text-ink-3"> / {devices.length}</span>
            </>
          }
          hint={tr("Connected now")}
          icon={Wifi}
          tone="bg-ok-soft text-ok"
        />
        <StatCard
          label={tr("Offline")}
          value={devices.length - online}
          hint={tr("Not connected, or never connected")}
          icon={Cpu}
          tone="bg-bad-soft text-bad"
        />
      </div>

      <FilterBar
        right={
          <>
            {canUpdate && (
              <label className="flex items-center gap-2 text-sm text-ink" title={tr("On: a terminal lets in only members with an active, paid-up plan. Others are switched off on it, never deleted.")}>
                <Switch checked={accessSettings.data?.followsPlan ?? false} disabled={!accessSettings.data} onCheckedChange={toggleRule} />
                {tr("Door access follows the plan")}
              </label>
            )}
            {canUpdate && (
              <label className="flex items-center gap-2 text-sm text-ink" title={tr("Days after a membership ends that the member can still enter. 0 = blocked the day after it ends.")}>
                {tr("Grace days")}
                <Input
                  key={accessSettings.data?.graceDays ?? "x"}
                  type="number"
                  min={0}
                  max={30}
                  defaultValue={accessSettings.data?.graceDays ?? 0}
                  disabled={!accessSettings.data}
                  onBlur={(e) => void saveGrace(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                  className="w-16 text-center"
                />
              </label>
            )}
            {canUpdate && (
              <Button variant="secondary" className="gap-1.5" disabled={syncing} onClick={syncMembers}>
                <RefreshCw className="w-3.5 h-3.5" />
                {tr("Sync members")}
              </Button>
            )}
            <SearchField value={search} onValueChange={setSearch} placeholder={tr("Search devices...")} />
            {onAdd && (
          <Button variant="primary" className="gap-1.5" onClick={onAdd}>
            <Plus className="w-3.5 h-3.5" />
            {tr("Add device")}
          </Button>
        )}
          </>
        }
      >
        <FilterSelect label={tr("Status")} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="ALL">{tr("All statuses")}</option>
          <option value="ONLINE">{tr("Online")}</option>
          <option value="OFFLINE">{tr("Offline")}</option>
        </FilterSelect>
      </FilterBar>

      <DataTable
        columns={columns}
        data={visible}
        pageSize={10}
        emptyMessage={isLoading ? tr("Loading devices...") : tr("No devices registered under this organization yet.")}
      />

      <DeviceControlDialog device={controlling} onClose={() => setControlling(null)} />
      <BatchResultDialog result={syncResult} title={tr("Members synced")} onClose={() => setSyncResult(null)} />
    </div>
  );
};
