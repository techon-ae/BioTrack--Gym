import React from "react";
import { ChevronRight, Home } from "lucide-react";
import { cn } from "../utils";
import { uiText } from "./ui-text";

export interface BreadcrumbItem {
  label: string;
  /** Makes the crumb a link. The last crumb (the current page) needs none. */
  onClick?: () => void;
}

export interface BreadcrumbProps {
  items: BreadcrumbItem[];
  /** Click on the home icon. */
  onHome?: () => void;
  className?: string;
}

/** "Home / Section / Page": the current page (last) is in the accent colour. */
export const Breadcrumb: React.FC<BreadcrumbProps> = ({ items, onHome, className }) => (
  <nav aria-label={uiText("Breadcrumb")} className={cn("flex items-center gap-2 text-[13px] min-w-0", className)}>
    <button
      type="button"
      onClick={onHome}
      aria-label={uiText("Home")}
      className="text-ink-3 hover:text-ink transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 rounded"
    >
      <Home className="h-4 w-4" />
    </button>
    {items.map((item, i) => {
      const last = i === items.length - 1;
      return (
        <React.Fragment key={`${item.label}-${i}`}>
          <ChevronRight className="h-3.5 w-3.5 text-ink-3 shrink-0" aria-hidden="true" />
          {item.onClick && !last ? (
            <button type="button" onClick={item.onClick} className="text-ink-2 hover:text-ink transition-colors truncate">
              {item.label}
            </button>
          ) : (
            <span className={cn("truncate", last ? "font-medium text-primary" : "text-ink-2")} aria-current={last ? "page" : undefined}>
              {item.label}
            </span>
          )}
        </React.Fragment>
      );
    })}
  </nav>
);
