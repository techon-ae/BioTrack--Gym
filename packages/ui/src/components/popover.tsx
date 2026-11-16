import * as React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { cn } from "../utils";

/**
 * A small card that opens next to the element that opened it (Radix Popover): for details
 * on demand, such as one calendar cell. Escape or a click outside closes it.
 *
 * Usually opened by a PopoverTrigger. For many possible openers (a grid of cells) keep one
 * controlled Popover and point PopoverAnchor's `virtualRef` at the element that was clicked.
 */
export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverAnchor = PopoverPrimitive.Anchor;
export const PopoverClose = PopoverPrimitive.Close;

export const PopoverContent = React.forwardRef<
  React.ComponentRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content> & { dark?: boolean }
>(({ className, sideOffset = 6, collisionPadding = 12, dark = false, ...props }, ref) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      collisionPadding={collisionPadding}
      className={cn(
        "z-[110] w-72 max-w-[calc(100vw-24px)] rounded-3xl border p-4 text-sm shadow-float outline-none",
        dark ? "border-slate-800 bg-slate-900 text-slate-100" : "border-white bg-white text-slate-900",
        className
      )}
      {...props}
    />
  </PopoverPrimitive.Portal>
));
PopoverContent.displayName = PopoverPrimitive.Content.displayName;
