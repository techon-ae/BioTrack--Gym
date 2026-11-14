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
        Permanently remove <strong className="text-slate-800">{device?.name}</strong> (S/N {device?.serialNumber}) from your organization. A
        device that has already collected punches cannot be deleted, because punches are never erased.
      </>
    }
    confirmLabel="Delete Device"
    isLoading={isLoading}
    onConfirm={onConfirm}
  />
);
