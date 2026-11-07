import React from "react";
import { cn } from "../utils";

/** Pulsing placeholder block for loading states. Size it with className. */
export const Skeleton: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => <div className={cn("animate-pulse rounded-md bg-slate-200/70", className)} {...props} />;
