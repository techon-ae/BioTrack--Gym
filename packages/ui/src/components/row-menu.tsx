import React from "react";
import { MoreHorizontal } from "lucide-react";
import { cn } from "../utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "./dropdown-menu";
import { uiText } from "./ui-text";

export interface RowMenuItem {
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
  /** "danger" shows the item in red. */
  tone?: "default" | "danger";
  /** A thin line is drawn above this item. */
  separated?: boolean;
}

export interface RowMenuProps {
  items: RowMenuItem[];
  /** Accessible name of the trigger, e.g. "Actions for Jane Doe". */
  label?: string;
  className?: string;
}

/** The "..." button at the end of a table row, opening a short menu of what can be done to it. */
export const RowMenu: React.FC<RowMenuProps> = ({ items, label = uiText("Row actions"), className }) => {
  if (items.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          className={cn(
            "inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-2 hover:bg-slate-100 hover:text-ink transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
            className
          )}
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 p-1.5">
        {items.map((item) => (
          <React.Fragment key={item.label}>
            {item.separated && <DropdownMenuSeparator />}
            <DropdownMenuItem
              onSelect={item.onSelect}
              className={cn("cursor-pointer gap-2.5 text-[13px] font-medium", item.tone === "danger" ? "text-bad focus:text-bad" : "text-ink")}
            >
              {item.icon && <item.icon className="h-4 w-4 shrink-0" />}
              {item.label}
            </DropdownMenuItem>
          </React.Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
