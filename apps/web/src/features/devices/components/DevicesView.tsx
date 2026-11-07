import React, { useMemo } from "react";
import {
  Cpu,
  Network,
  Building2,
  Plus,
  Edit3,
  Trash2,
  UserPlus,
  Clock,
  Layers,
  Wifi,
  KeyRound,
} from "lucide-react";
import { DataTable, type ColumnDef, Badge, Button, Card } from "@biometric/ui";
import type { DeviceItem, DeviceType } from "../services/devices.service";

export const DEVICE_TYPE_LABEL: Record<DeviceType, string> = {
  REGISTRATION: "Registration",
  ATTENDANCE: "Attendance",
  BOTH: "Registration & Attendance",
};

const TYPE_BADGE: Record<DeviceType, "info" | "success" | "purple"> = {
  REGISTRATION: "info",
  ATTENDANCE: "success",
  BOTH: "purple",
};

// A device counts as online if it has been seen within this window.
const ONLINE_WINDOW_MS = 5 * 60 * 1000;

export function getConnectionStatus(lastSeenAt?: string | null): {
  label: string;
  variant: "success" | "danger" | "neutral";
  dot: string;
} {
  if (!lastSeenAt) return { label: "Never connected", variant: "neutral", dot: "bg-slate-400" };
  const age = Date.now() - new Date(lastSeenAt).getTime();
  return age <= ONLINE_WINDOW_MS
    ? { label: "Online", variant: "success", dot: "bg-emerald-500 animate-pulse" }
    : { label: "Offline", variant: "danger", dot: "bg-rose-500" };
}

interface DevicesViewProps {
  devices: DeviceItem[];
  canManage: boolean;
  isLoading?: boolean;
  onOpenCreate: () => void;
  onEdit: (device: DeviceItem) => void;
  onDelete: (device: DeviceItem) => void;
  onRotateSecret: (device: DeviceItem) => void;
}

export const DevicesView: React.FC<DevicesViewProps> = ({
  devices,
  canManage,
  isLoading,
  onOpenCreate,
  onEdit,
  onDelete,
  onRotateSecret,
}) => {
  const columns = useMemo<ColumnDef<DeviceItem>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Device",
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold text-slate-900 text-sm block">{row.original.name}</span>
              <span className="text-[11px] text-slate-400 font-mono">
                S/N: {row.original.serialNumber}
              </span>
            </div>
          </div>
        ),
      },
      {
        accessorKey: "ipAddress",
        header: "Device IP",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 text-xs text-slate-700 font-mono font-medium">
            <Network className="w-3.5 h-3.5 text-slate-400" />
            <span>{row.original.ipAddress || "—"}</span>
          </div>
        ),
      },
      {
        accessorKey: "branchName",
        header: "Branch",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
            <Building2 className="w-3.5 h-3.5 text-indigo-500" />
            <span>{row.original.branchName}</span>
          </div>
        ),
      },
      {
        accessorKey: "deviceType",
        header: "Device Type",
        cell: ({ row }) => (
          <Badge variant={TYPE_BADGE[row.original.deviceType]}>
            {DEVICE_TYPE_LABEL[row.original.deviceType]}
          </Badge>
        ),
      },
      {
        id: "connection",
        header: "Connection",
        cell: ({ row }) => {
          const status = getConnectionStatus(row.original.lastSeenAt);
          return (
            <div title={row.original.lastSeenAt ? `Last seen ${new Date(row.original.lastSeenAt).toLocaleString()}` : "No heartbeat received yet"}>
              <Badge variant={status.variant}>
                <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${status.dot}`} />
                {status.label}
              </Badge>
              <span className="block text-[10px] text-slate-500 mt-0.5">
                {row.original.connectionMode === "PULL" ? "Server pulls" : "Device pushes"}
              </span>
              {row.original.lastSyncError && (
                <span className="block text-[10px] text-rose-600 mt-0.5 max-w-[180px] truncate" title={row.original.lastSyncError}>
                  {row.original.lastSyncError}
                </span>
              )}
            </div>
          );
        },
      },
      ...(canManage
        ? ([
            {
              id: "actions",
              header: "Actions",
              cell: ({ row }) => (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onEdit(row.original)}
                    title="Edit device"
                    className="p-1.5 bg-white hover:bg-blue-50 text-blue-600 rounded-md border border-blue-200 transition-colors shadow-2xs"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRotateSecret(row.original)}
                    title="Issue a new device secret"
                    className="p-1.5 bg-white hover:bg-amber-50 text-amber-600 rounded-md border border-amber-200 transition-colors shadow-2xs"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(row.original)}
                    title="Delete device"
                    className="p-1.5 bg-white hover:bg-rose-50 text-rose-600 rounded-md border border-rose-200 transition-colors shadow-2xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ),
            },
          ] as ColumnDef<DeviceItem>[])
        : []),
    ],
    [canManage, onEdit, onDelete, onRotateSecret]
  );

  const registrationCount = devices.filter(
    (d) => d.deviceType === "REGISTRATION" || d.deviceType === "BOTH"
  ).length;
  const attendanceCount = devices.filter(
    (d) => d.deviceType === "ATTENDANCE" || d.deviceType === "BOTH"
  ).length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Total Devices</span>
            <span className="text-2xl font-bold text-slate-900 block mt-0.5">{devices.length}</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <Cpu className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Online Now</span>
            <span className="text-2xl font-bold text-emerald-600 block mt-0.5">
              {devices.filter((d) => getConnectionStatus(d.lastSeenAt).label === "Online").length}
              <span className="text-sm text-slate-400 font-semibold"> / {devices.length}</span>
            </span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Wifi className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Capabilities</span>
            <span className="text-sm font-bold text-slate-800 block mt-1.5">
              <UserPlus className="w-3.5 h-3.5 text-blue-500 inline mr-1 -mt-0.5" />
              {registrationCount} Registration
              <span className="text-slate-300 mx-1.5">|</span>
              <Clock className="w-3.5 h-3.5 text-emerald-500 inline mr-1 -mt-0.5" />
              {attendanceCount} Attendance
            </span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Layers className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Quick Action</span>
            <span className="text-xs text-slate-500 block mt-1">Register a biometric terminal</span>
          </div>
          {canManage && (
            <Button
              variant="primary"
              size="sm"
              onClick={onOpenCreate}
              className="text-xs shadow-xs flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Device
            </Button>
          )}
        </Card>
      </div>

      <DataTable
        columns={columns}
        data={devices}
        pageSize={10}
        emptyMessage={
          isLoading ? "Loading devices..." : "No devices registered under this organization yet."
        }
      />
    </div>
  );
};
