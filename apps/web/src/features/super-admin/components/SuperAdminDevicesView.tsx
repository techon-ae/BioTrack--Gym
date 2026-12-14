import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Cpu, PlugZap, Unplug, Wifi } from "lucide-react";
import {
  ConfirmDialog,
  DataTable,
  FilterBar,
  RowMenu,
  SearchField,
  StatCard,
  StatusBadge,
  formatInstantDateTime,
  toast,
  type ColumnDef,
} from "@biometric/ui";
import { deviceStatus } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { useNow } from "@/lib/useNow";
import { superAdminApi, superAdminKeys, type PlatformDevice } from "../services/super-admin.service";
import { tr } from "@/i18n";

const PROTOCOL_LABEL: Record<string, string> = {
  ZKTECO_PULL: "ZKTeco (server reads it)",
  ZKTECO_ADMS: "ZKTeco (sends to server)",
  TIMMY_WS: "Timmy (sends to server)",
  TIMMY_HTTP: "Timmy (server reads it)",
  GENERIC_JSON: "Other",
};

const STATUS = {
  ONLINE: { badge: "ONLINE", label: "Online" },
  OFFLINE: { badge: "OFFLINE", label: "Offline" },
  NEVER: { badge: "PENDING", label: "Never connected" },
} as const;

/** Real devices of all companies; the list is read again every 10 seconds. */
export const SuperAdminDevicesView: React.FC = () => {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: superAdminKeys.devices, queryFn: superAdminApi.getDevices, refetchInterval: 10_000 });
  const now = useNow(10_000);
  const [search, setSearch] = useState("");
  const [releasing, setReleasing] = useState<PlatformDevice | null>(null);
  const release = useMutation({
    mutationFn: (serial: string) => superAdminApi.releaseDeviceSerial(serial),
    onSuccess: (res) => {
      toast.success(res.message);
      setReleasing(null);
      void queryClient.invalidateQueries({ queryKey: superAdminKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not release the serial number."))),
  });

  const devices = useMemo(() => query.data ?? [], [query.data]);
  const statusOf = React.useCallback(
    (d: PlatformDevice) => deviceStatus(d.lastSeenAt, d.liveOnline, Number(now)),
    [now]
  );
  const count = (status: string) => devices.filter((d) => statusOf(d) === status).length;
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return devices.filter(
      (d) => !q || [d.name, d.serialNumber, d.companyName, d.branchName, d.ipAddress ?? ""].some((v) => v.toLowerCase().includes(q))
    );
  }, [devices, search]);

  const columns = useMemo<ColumnDef<PlatformDevice>[]>(
    () => [
      {
        accessorKey: "name",
        header: tr("Device"),
        cell: ({ row }) => (
          <div>
            <span className="block text-sm font-semibold text-ink">{row.original.name}</span>
            <span className="font-mono text-[11px] text-ink-3">{row.original.serialNumber}</span>
          </div>
        ),
      },
      {
        accessorKey: "companyName",
        header: tr("Company"),
        cell: ({ row }) => (
          <div>
            <span className="block text-sm text-ink">{row.original.companyName}</span>
            <span className="text-[11px] text-ink-3">{row.original.branchName}</span>
          </div>
        ),
      },
      {
        accessorKey: "protocol",
        header: tr("Type"),
        cell: ({ row }) => <span className="text-xs text-ink-2">{tr(PROTOCOL_LABEL[row.original.protocol] ?? row.original.protocol)}</span>,
      },
      {
        id: "status",
        header: tr("Status"),
        cell: ({ row }) => {
          const d = row.original;
          const status = STATUS[statusOf(d)];
          return (
            <div className="max-w-64">
              {d.isActive ? <StatusBadge status={status.badge} label={tr(status.label)} /> : <StatusBadge status="INACTIVE" label={tr("Switched off")} />}
              {d.lastSyncError && <span className="mt-1 block truncate text-[11px] text-bad" title={d.lastSyncError}>{d.lastSyncError}</span>}
            </div>
          );
        },
      },
      {
        accessorKey: "lastSeenAt",
        header: tr("Last seen"),
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-ink-2">
            {row.original.lastSeenAt ? formatInstantDateTime(row.original.lastSeenAt) : tr("Never")}
          </span>
        ),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <RowMenu
              label={tr("Actions for {name}", { name: row.original.name })}
              items={[{ label: tr("Release serial number"), icon: Unplug, tone: "danger", onSelect: () => setReleasing(row.original) }]}
            />
          </div>
        ),
      },
    ],
    [statusOf]
  );

  if (query.isError) {
    return (
      <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        {errorMessage(query.error, tr("Could not load the devices."))}
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={tr("Devices")} value={devices.length} hint={tr("Registered now")} icon={Cpu} />
        <StatCard label={tr("Online")} value={count("ONLINE")} hint={tr("Connected or just seen")} icon={Wifi} />
        <StatCard label={tr("Offline")} value={count("OFFLINE")} hint={tr("Seen before, not now")} icon={Unplug} />
        <StatCard label={tr("Never connected")} value={count("NEVER")} hint={tr("Registered, never heard from")} icon={PlugZap} />
      </div>
      <FilterBar right={<SearchField value={search} onValueChange={setSearch} placeholder={tr("Search device, serial, company...")} />}>
        <span className="text-sm text-ink-2">
          {visible.length} {visible.length === 1 ? tr("device") : tr("devices")}
        </span>
      </FilterBar>
      <DataTable
        columns={columns}
        data={visible}
        pageSize={10}
        noun="devices"
        isLoading={query.isLoading}
        emptyMessage={devices.length ? tr("No device matches the search.") : tr("No company has registered a device yet.")}
      />
      <ConfirmDialog
        open={releasing !== null}
        onOpenChange={(open) => !open && setReleasing(null)}
        title={tr("Release this serial number?")}
        description={tr("\"{v}\" is removed from {v2}, and {v3} can be registered again. Its punches are kept.", { v: releasing?.name ?? "", v2: releasing?.companyName ?? tr("its company"), v3: releasing?.serialNumber ?? "" })}
        confirmLabel={tr("Release")}
        variant="danger"
        isLoading={release.isPending}
        onConfirm={() => releasing && release.mutate(releasing.serialNumber)}
      />
    </div>
  );
};
