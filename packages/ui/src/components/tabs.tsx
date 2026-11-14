import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "../utils";

export const Tabs = TabsPrimitive.Root;

export const TabsList = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> & { dark?: boolean }
>(({ className, dark = false, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      "inline-flex h-12 items-center justify-center gap-1 rounded-full p-1.5 text-slate-500",
      dark ? "bg-slate-900 border border-slate-800" : "bg-white shadow-card",
      className
    )}
    {...props}
  />
));
TabsList.displayName = TabsPrimitive.List.displayName;

export const TabsTrigger = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger> & { dark?: boolean }
>(({ className, dark = false, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "group inline-flex items-center justify-center whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold text-ink-2 hover:bg-slate-100 hover:text-ink data-[state=active]:hover:bg-primary ring-offset-white transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
      dark
        ? "text-slate-400 data-[state=active]:bg-blue-600 data-[state=active]:text-white data-[state=active]:shadow-xs"
        : "data-[state=active]:bg-gradient-to-b data-[state=active]:from-[#5b8cff] data-[state=active]:to-primary data-[state=active]:text-white data-[state=active]:shadow-glow",
      className
    )}
    {...props}
  />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

export const TabsContent = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-2 ring-offset-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2",
      className
    )}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;


/** Small count chip for inside a TabsTrigger; turns white on the active (blue) tab. */
export const TabsCount: React.FC<React.HTMLAttributes<HTMLSpanElement>> = ({ className, ...props }) => (
  <span
    className={cn(
      "rounded-full bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums text-ink-2 transition-colors group-data-[state=active]:bg-white/25 group-data-[state=active]:text-white",
      className
    )}
    {...props}
  />
);
