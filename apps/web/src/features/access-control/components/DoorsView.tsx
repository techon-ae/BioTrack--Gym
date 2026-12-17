import React, { useMemo } from "react";
import { DoorOpen } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { FormSection, Input, Select, toast, type ColumnDef } from "@biometric/ui";
import { ANTI_PASSBACK_LABEL, ANTI_PASSBACK_SIDES, MAX_DOOR_NO, type AntiPassbackSide } from "@biometric/shared";
import { SetupListShell } from "@/features/gym-setup/components/SetupListShell";
import type { SetupViewProps } from "@/features/gym-setup/components/setup-view-props";
import { devicesApi } from "@/features/devices/services/devices.service";
import { errorMessage } from "@/lib/error-message";
import { tr } from "@/i18n";
import { useAreas, useDoors, useTimezones } from "../hooks/useAccessControl";
import { doorsApi, type DoorInput, type DoorItem } from "../services/access-control.service";

interface Form {
  branchId: string;
  name: string;
  deviceId: string;
  doorNo: string;
  areaId: string;
  antiPassback: AntiPassbackSide;
  accessTimezoneId: string;
  isActive: boolean;
}

const toForm = (d: DoorItem): Form => ({
  branchId: d.branchId,
  name: d.name,
  deviceId: d.deviceId ?? "",
  doorNo: String(d.doorNo),
  areaId: d.areaId ?? "",
  antiPassback: d.antiPassback,
  accessTimezoneId: d.accessTimezoneId ?? "",
  isActive: d.isActive,
});

function toInput(f: Form): { input: DoorInput } | { error: string } {
  if (!f.branchId) return { error: "Pick the branch." };
  if (!f.name.trim()) return { error: "Enter a name." };
  const no = Number(f.doorNo);
  if (!Number.isInteger(no) || no < 1 || no > MAX_DOOR_NO) return { error: `The door number is 1 to ${MAX_DOOR_NO}.` };
  return {
    input: {
      branchId: f.branchId,
      name: f.name.trim(),
      deviceId: f.deviceId || null,
      doorNo: no,
      areaId: f.areaId || null,
      antiPassback: f.antiPassback,
      accessTimezoneId: f.accessTimezoneId || null,
      isActive: f.isActive,
    },
  };
}

/** Doors: the terminal and door number, area, anti-passback side and the door's own hours. */
export const DoorsView: React.FC<SetupViewProps> = ({ can, branches }) => {
  const list = useDoors();
  const areas = useAreas();
  const zones = useTimezones();
  const devices = useQuery({ queryKey: ["access-control", "device-options"], queryFn: devicesApi.getDevices, staleTime: 60_000 });

  const columns = useMemo<ColumnDef<DoorItem, unknown>[]>(
    () => [
      { accessorKey: "name", header: tr("Door"), cell: ({ row }) => <span className="font-medium text-ink">{row.original.name}</span> },
      { accessorKey: "branchName", header: tr("Branch") },
      {
        id: "device",
        header: tr("Device"),
        cell: ({ row }) => (row.original.deviceName ? `${row.original.deviceName} #${row.original.doorNo}` : <span className="text-ink-3">{tr("None")}</span>),
      },
      { id: "area", header: tr("Area"), cell: ({ row }) => row.original.areaName ?? "" },
      { id: "passback", header: tr("Anti-passback"), cell: ({ row }) => tr(ANTI_PASSBACK_LABEL[row.original.antiPassback]) },
      { id: "hours", header: tr("Hours"), cell: ({ row }) => row.original.accessTimezoneName ?? "" },
      { accessorKey: "plansCount", header: tr("Plans") },
    ],
    []
  );

  return (
    <SetupListShell<DoorItem, Form>
      noun="door"
      items={list.items}
      isLoading={list.isLoading}
      columns={columns}
      searchText={(d) => `${d.branchName} ${d.deviceName ?? ""} ${d.areaName ?? ""}`}
      emptyForm={{ branchId: branches[0]?.id ?? "", name: "", deviceId: "", doorNo: "1", areaId: "", antiPassback: "NONE", accessTimezoneId: "", isActive: true }}
      toForm={toForm}
      toInput={toInput}
      withActive={(d, isActive) => ({
        branchId: d.branchId, name: d.name, deviceId: d.deviceId, doorNo: d.doorNo, areaId: d.areaId,
        antiPassback: d.antiPassback, accessTimezoneId: d.accessTimezoneId, isActive,
      })}
      save={list.save as never}
      remove={list.remove}
      canCreate={can("doors", "create")}
      canUpdate={can("doors", "update")}
      canDelete={can("doors", "delete")}
      dialogSize="md"
      extraActions={(d) =>
        can("doors", "update") && d.isActive && d.deviceId
          ? [
              {
                label: tr("Open now"),
                icon: DoorOpen,
                onSelect: () =>
                  doorsApi.open(d.id, 5).then(
                    (r) => toast.success(r.message),
                    (err) => toast.error(errorMessage(err, tr("Could not open the door.")))
                  ),
              },
            ]
          : []
      }
      renderForm={(f, set) => (
        <FormSection columns={2}>
          {branches.length > 1 && (
            <Select label={tr("Branch")} required value={f.branchId} onChange={(e) => set({ ...f, branchId: e.target.value, deviceId: "", areaId: "" })}>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </Select>
          )}
          <Input label={tr("Name")} required value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />
          <Select label={tr("Device")} value={f.deviceId} onChange={(e) => set({ ...f, deviceId: e.target.value })}>
            <option value="">{tr("None")}</option>
            {(devices.data ?? []).filter((d) => d.branchId === f.branchId).map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </Select>
          <Input label={tr("Door number")} inputMode="numeric" value={f.doorNo} onChange={(e) => set({ ...f, doorNo: e.target.value })} />
          <Select label={tr("Area")} value={f.areaId} onChange={(e) => set({ ...f, areaId: e.target.value })}>
            <option value="">{tr("None")}</option>
            {areas.items.filter((a) => a.branchId === f.branchId && (a.isActive || a.id === f.areaId)).map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </Select>
          <Select label={tr("Anti-passback")} value={f.antiPassback} onChange={(e) => set({ ...f, antiPassback: e.target.value as AntiPassbackSide })}>
            {ANTI_PASSBACK_SIDES.map((s) => (
              <option key={s} value={s}>{tr(ANTI_PASSBACK_LABEL[s])}</option>
            ))}
          </Select>
          <div className="sm:col-span-2">
            <Select label={tr("Hours of this door")} value={f.accessTimezoneId} onChange={(e) => set({ ...f, accessTimezoneId: e.target.value })}>
              <option value="">{tr("Only the plan's hours")}</option>
              {zones.items.filter((z) => z.isActive || z.id === f.accessTimezoneId).map((z) => (
                <option key={z.id} value={z.id}>{`${z.name} (${z.text})`}</option>
              ))}
            </Select>
          </div>
        </FormSection>
      )}
    />
  );
};
