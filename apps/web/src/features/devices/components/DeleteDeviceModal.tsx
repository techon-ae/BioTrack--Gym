import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Button,
} from "@biometric/ui";
import type { DeviceItem } from "../services/devices.service";

interface DeleteDeviceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  device: DeviceItem | null;
  onConfirm: () => void;
  isLoading: boolean;
}

export const DeleteDeviceModal: React.FC<DeleteDeviceModalProps> = ({
  open,
  onOpenChange,
  device,
  onConfirm,
  isLoading,
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent dark={false} className="max-w-md">
      <DialogHeader>
        <DialogTitle>Delete Device</DialogTitle>
        <DialogDescription>
          Permanently remove <strong className="text-slate-800">{device?.name}</strong> (S/N{" "}
          {device?.serialNumber}) from your organization. A device that has already collected
          punches cannot be deleted, because punches are never erased.
        </DialogDescription>
      </DialogHeader>
      <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
        <Button variant="outline" size="sm" type="button" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button variant="danger" size="sm" type="button" onClick={onConfirm} disabled={isLoading}>
          {isLoading ? "Deleting..." : "Delete Device"}
        </Button>
      </div>
    </DialogContent>
  </Dialog>
);
