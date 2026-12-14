import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "../utils";
import { uiText } from "./ui-text";

/** A panel that slides in from one side of the screen (Radix Dialog underneath: focus trap, Escape, click outside). */
export const Sheet = DialogPrimitive.Root;
export const SheetTitle = DialogPrimitive.Title;
export const SheetDescription = DialogPrimitive.Description;

const SIDES = {
  left: "left-0 data-[state=open]:slide-in-from-left data-[state=closed]:slide-out-to-left",
  right: "right-0 data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right",
};

export const SheetContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & { side?: keyof typeof SIDES }
>(({ className, children, side = "right", ...props }, ref) => (
  <DialogPrimitive.Portal>
    {/* Below the Dialog layer, so a confirm prompt opened from the panel sits on top of it. */}
    <DialogPrimitive.Overlay className="fixed inset-0 z-[90] bg-slate-950/20 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        "fixed inset-y-0 z-[95] flex w-full max-w-sm flex-col bg-white text-slate-900 shadow-float duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out focus:outline-none",
        SIDES[side],
        className
      )}
      {...props}
    >
      {children}
      <DialogPrimitive.Close className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
        <X className="h-4 w-4" />
        <span className="sr-only">{uiText("Close")}</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
));
SheetContent.displayName = "SheetContent";
