import React from "react";
import { ConfirmDialog } from "@biometric/ui";
import type { DeviceItem } from "../services/devices.service";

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
    title="Delete Device"
    description={
      <>
        Remove <strong className="text-slate-800">{device?.name}</strong> (S/N {device?.serialNumber}). It stops syncing and leaves this list.
        Punches it already collected stay in attendance and reports, marked as from a removed device. The serial number can be registered again.
      </>
    }
    confirmLabel="Delete Device"
    isLoading={isLoading}
    onConfirm={onConfirm}
  />
);
