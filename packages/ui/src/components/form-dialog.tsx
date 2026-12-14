import React from "react";
import { cn } from "../utils";
import { Button } from "./button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./dialog";
import { uiText } from "./ui-text";

const SIZES = {
  sm: "max-w-lg",
  md: "max-w-3xl",
  lg: "max-w-4xl",
  xl: "max-w-5xl",
} as const;

export interface FormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Shown next to the title (a status badge, for example). */
  badge?: React.ReactNode;
  /** Width of the dialog: sm 448 px, md 576 px, lg 672 px, xl 768 px (never wider than the screen). */
  size?: keyof typeof SIZES;
  dark?: boolean;
  /** Makes the body a form: Enter submits, and the default submit button appears. */
  onSubmit?: (e: React.FormEvent) => void;
  submitLabel?: string;
  /** Text of the submit button while `isLoading`. */
  loadingLabel?: string;
  isLoading?: boolean;
  submitDisabled?: boolean;
  submitVariant?: "primary" | "danger";
  cancelLabel?: string;
  /** Replaces the default buttons (Cancel and Submit; just Close when there is no form). */
  footer?: React.ReactNode;
  /** No footer bar at all (a step that brings its own buttons). */
  hideFooter?: boolean;
  /** Small text at the bottom left, next to the buttons. */
  footerNote?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/**
 * The frame of every form-style modal: a fixed header, a body that scrolls, and a footer that
 * stays in view, so the buttons are never lost below a long form. Put the fields in
 * `FormSection`s. Confirmations (yes/no) use `ConfirmDialog` instead.
 */
export const FormDialog: React.FC<FormDialogProps> = ({
  open,
  onOpenChange,
  title,
  description,
  badge,
  size = "md",
  dark = false,
  onSubmit,
  submitLabel = uiText("Save"),
  loadingLabel,
  isLoading = false,
  submitDisabled = false,
  submitVariant = "primary",
  cancelLabel = uiText(onSubmit ? "Cancel" : "Close"),
  footer,
  hideFooter = false,
  footerNote,
  className,
  children,
}) => {
  const buttons = footer ?? (
    <>
      <Button variant="outline" size="sm" type="button" onClick={() => onOpenChange(false)} disabled={isLoading}>
        {cancelLabel}
      </Button>
      {onSubmit && (
        <Button variant={submitVariant} size="sm" type="submit" disabled={isLoading || submitDisabled}>
          {isLoading ? (loadingLabel ?? submitLabel) : submitLabel}
        </Button>
      )}
    </>
  );

  const body = (
    <>
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-7">{children}</div>
      {!hideFooter && (
        <div
          className={cn(
            "flex items-center justify-between gap-4 px-6 py-3.5 border-t",
            dark ? "border-slate-800 bg-slate-900" : "border-white bg-white"
          )}
        >
          <div className={cn("text-[11px] leading-snug min-w-0", dark ? "text-slate-400" : "text-slate-500")}>{footerNote}</div>
          <div className="flex gap-2 shrink-0">{buttons}</div>
        </div>
      )}
    </>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dark={dark} className={cn("w-[94vw] p-0 gap-0 flex flex-col max-h-[90vh] overflow-hidden", SIZES[size], className)}>
        <DialogHeader
          className={cn("px-6 pt-5 pb-4 border-b pe-12", dark ? "border-slate-800 bg-slate-900/60" : "border-slate-200 bg-slate-50/70")}
        >
          <div className="flex items-center gap-2.5">
            <DialogTitle className={cn("text-lg font-semibold", dark ? "text-slate-100" : "text-slate-900")}>{title}</DialogTitle>
            {badge}
          </div>
          {description && (
            <DialogDescription className={cn("text-xs leading-relaxed", dark ? "text-slate-400" : "text-slate-500")}>
              {description}
            </DialogDescription>
          )}
        </DialogHeader>

        {onSubmit ? (
          <form onSubmit={onSubmit} className="flex flex-col min-h-0 flex-1">
            {body}
          </form>
        ) : (
          <div className="flex flex-col min-h-0 flex-1">{body}</div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export interface FormSectionProps {
  /** Heading of the group; leave out for a group with no heading. */
  title?: string;
  hint?: string;
  /** Number of columns on wide screens (default 2). A child can use `sm:col-span-2` to span the row. */
  columns?: 1 | 2 | 3;
  dark?: boolean;
  children: React.ReactNode;
}

const COLUMNS = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3" } as const;

/** A titled group of fields in a grid. */
export const FormSection: React.FC<FormSectionProps> = ({ title, hint, columns = 2, dark = false, children }) => (
  <section>
    {title && (
      <div className={cn("flex items-baseline justify-between gap-3 mb-3 pb-2 border-b", dark ? "border-slate-800" : "border-slate-100")}>
        <h3 className={cn("text-[11px] font-bold uppercase tracking-wider", dark ? "text-slate-400" : "text-slate-500")}>{title}</h3>
        {hint && <span className="text-[11px] text-slate-400">{hint}</span>}
      </div>
    )}
    <div className={cn("grid grid-cols-1 gap-x-4 gap-y-4", COLUMNS[columns])}>{children}</div>
  </section>
);
