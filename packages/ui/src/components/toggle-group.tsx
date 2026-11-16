import * as React from "react";
import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group";
import { cn } from "../utils";

type Variant = "chips" | "segmented";

const VariantContext = React.createContext<Variant>("chips");

/**
 * A row of on/off buttons (Radix ToggleGroup). Use type="multiple" to let several
 * be on at once (e.g. weekend days) or type="single" for one choice.
 * Arrow keys move between items; each item reports its pressed state.
 *
 * variant "chips" (default): separate outlined buttons; callers size the items.
 * variant "segmented": one grey track with the chosen option raised in white, for
 * picking one view of the same thing (Today / Yesterday / This month).
 */
export const ToggleGroup = React.forwardRef<
  React.ComponentRef<typeof ToggleGroupPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Root> & { variant?: Variant }
>(({ className, variant = "chips", ...props }, ref) => (
  <VariantContext.Provider value={variant}>
    <ToggleGroupPrimitive.Root
      ref={ref}
      className={cn(
        variant === "segmented"
          ? "inline-flex max-w-full flex-wrap gap-1 rounded-full bg-white p-1.5 shadow-card ring-1 ring-slate-200"
          : "flex flex-wrap gap-1.5",
        className
      )}
      {...props}
    />
  </VariantContext.Provider>
));
ToggleGroup.displayName = ToggleGroupPrimitive.Root.displayName;

export const ToggleGroupItem = React.forwardRef<
  React.ComponentRef<typeof ToggleGroupPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Item> & { dark?: boolean }
>(({ className, dark = false, ...props }, ref) => {
  const variant = React.useContext(VariantContext);
  return (
    <ToggleGroupPrimitive.Item
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1",
        "disabled:cursor-not-allowed disabled:opacity-70",
        variant === "segmented"
          ? "rounded-full px-4 py-2 text-xs font-semibold text-ink-2 hover:bg-slate-100 hover:text-ink data-[state=on]:bg-gradient-to-b data-[state=on]:from-[#5b8cff] data-[state=on]:to-primary data-[state=on]:text-white data-[state=on]:shadow-glow"
          : cn(
              "rounded-lg border text-xs",
              dark
                ? "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600 data-[state=on]:border-blue-500 data-[state=on]:bg-blue-500/15 data-[state=on]:text-blue-200"
                : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 data-[state=on]:border-slate-400/60 data-[state=on]:text-slate-900"
            ),
        className
      )}
      {...props}
    />
  );
});
ToggleGroupItem.displayName = ToggleGroupPrimitive.Item.displayName;
