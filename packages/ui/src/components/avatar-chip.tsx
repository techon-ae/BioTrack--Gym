import React from "react";
import { cn } from "../utils";
import { Avatar } from "./avatar";

export interface AvatarChipProps extends React.HTMLAttributes<HTMLSpanElement> {
  name: string;
  /** Photo; the initials show when there is none. */
  src?: string | null;
}

/** A person as a small bordered chip: round picture, then the name. */
export const AvatarChip: React.FC<AvatarChipProps> = ({ name, src, className, ...props }) => (
  <span
    className={cn("inline-flex items-center gap-2 rounded-full border border-line bg-white py-0.5 ps-0.5 pe-3 text-[13px] font-medium text-ink max-w-full", className)}
    {...props}
  >
    {src ? (
      <img src={src} alt="" className="h-6 w-6 shrink-0 rounded-full object-cover" loading="lazy" />
    ) : (
      <Avatar name={name} size="sm" className="h-6 w-6 text-[10px]" />
    )}
    <span className="truncate">{name}</span>
  </span>
);
