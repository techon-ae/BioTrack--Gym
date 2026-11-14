import React from "react";
import { cn } from "../utils";

/** Shimmering placeholder block for loading states. Size it with className. */
export const Skeleton: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => (
  <div
    className={cn(
      "animate-shimmer rounded-lg bg-[length:200%_100%] bg-[linear-gradient(90deg,rgb(203_213_225/0.45)_25%,rgb(241_245_249/0.95)_50%,rgb(203_213_225/0.45)_75%)] motion-reduce:animate-none",
      className
    )}
    aria-hidden="true"
    {...props}
  />
);
