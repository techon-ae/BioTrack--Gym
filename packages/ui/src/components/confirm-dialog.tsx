import React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./dialog";
import { Button } from "./button";
import { uiText } from "./ui-text";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "primary";
  isLoading?: boolean;
  onConfirm: () => void;
  dark?: boolean;
  /** Optional extra content between the text and the buttons, e.g. a note field. */
  children?: React.ReactNode;
}

/** Yes/no confirmation modal (delete, deactivate, terminate). */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = uiText("Confirm"),
  cancelLabel = uiText("Cancel"),
  variant = "danger",
  isLoading,
  onConfirm,
  dark,
  children,
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent dark={dark} className="max-w-md">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription className="text-sm">{description}</DialogDescription>}
      </DialogHeader>
      {children && <div className="mt-4">{children}</div>}
      <DialogFooter className="mt-4">
        <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={isLoading}>
          {cancelLabel}
        </Button>
        <Button variant={variant} size="sm" onClick={onConfirm} isLoading={isLoading}>
          {confirmLabel}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
