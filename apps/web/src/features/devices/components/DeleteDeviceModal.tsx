import React from "react";
import { ConfirmDialog } from "@biometric/ui";
import type { DeviceItem } from "../services/devices.service";
import { tr } from "@/i18n";

interface DeleteDeviceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  device: DeviceItem | null;
  onConfirm: () => void;
  isLoading: boolean;
}

export const DeleteDeviceModal: React.FC<DeleteDeviceModalProps> = ({ open, onOpenChange, device, onConfirm, isLoading }) => (
  <ConfirmDialog
    open={open}
    onOpenChange={onOpenChange}
    title={tr("Delete Device")}
    description={
      <>
        {tr("Remove") + " "}<strong className="text-slate-800">{device?.name}</strong>{" " + tr("(S/N {serialNumber}). It stops syncing and leaves this list. Punches it already collected stay in attendance and reports, marked as from a removed device. The serial number can be registered again.", { serialNumber: device?.serialNumber })}
      </>
    }
    confirmLabel={tr("Delete Device")}
    isLoading={isLoading}
    onConfirm={onConfirm}
  />
);
