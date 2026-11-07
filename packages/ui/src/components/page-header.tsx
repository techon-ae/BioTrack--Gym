import React from "react";
import { cn } from "../utils";

export interface PageHeaderProps {
  title: string;
  description?: string;
  /** Filter chips shown beside the title. */
  badges?: React.ReactNode;
  /** Right-aligned actions, usually Buttons. */
  actions?: React.ReactNode;
  className?: string;
}

/** Standard page title row: title + description on the left, actions on the right. */
export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  badges,
  actions,
  className,
}) => (
  <div
    className={cn(
      "flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4",
      className
    )}
  >
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{title}</h1>
        {badges}
      </div>
      {description && <p className="text-sm text-slate-500 mt-0.5">{description}</p>}
    </div>
    {actions && <div className="flex items-center gap-2.5 shrink-0">{actions}</div>}
  </div>
);
