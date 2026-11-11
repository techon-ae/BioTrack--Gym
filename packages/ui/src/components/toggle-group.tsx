import * as React from "react";
import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group";
import { cn } from "../utils";

/**
 * A row of on/off buttons (Radix ToggleGroup). Use type="multiple" to let several
 * be on at once (e.g. weekend days) or type="single" for one choice.
 * Arrow keys move between items; each item reports its pressed state.
 */
export const ToggleGroup = React.forwardRef<
  React.ComponentRef<typeof ToggleGroupPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Root>
>(({ className, ...props }, ref) => (
  <ToggleGroupPrimitive.Root ref={ref} className={cn("flex flex-wrap gap-1.5", className)} {...props} />
));
ToggleGroup.displayName = ToggleGroupPrimitive.Root.displayName;

export const ToggleGroupItem = React.forwardRef<
  React.ComponentRef<typeof ToggleGroupPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Item> & { dark?: boolean }
>(({ className, dark = false, ...props }, ref) => (
  <ToggleGroupPrimitive.Item
    ref={ref}
    className={cn(
      "inline-flex items-center justify-center rounded-lg border text-xs font-medium transition-colors",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1",
      "disabled:cursor-not-allowed disabled:opacity-70",
      dark
        ? "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600 data-[state=on]:border-blue-500 data-[state=on]:bg-blue-500/15 data-[state=on]:text-blue-200"
        : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 data-[state=on]:border-slate-400/60 data-[state=on]:text-slate-900",
      className
    )}
    {...props}
  />
));
ToggleGroupItem.displayName = ToggleGroupPrimitive.Item.displayName;
