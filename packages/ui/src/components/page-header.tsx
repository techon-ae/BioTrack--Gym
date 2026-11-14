import React from "react";
import { Star } from "lucide-react";
import { cn } from "../utils";

export interface PageHeaderProps {
  title: string;
  description?: string;
  /** Icon of the rounded tile in front of the title. */
  icon?: React.ComponentType<{ className?: string }>;
  /** Filter chips shown beside the title. */
  badges?: React.ReactNode;
  /** Right-aligned actions, usually Buttons. */
  actions?: React.ReactNode;
  className?: string;
}

/** Standard page title row: icon tile, title with star, muted subtitle; actions on the right if any. */
export const PageHeader: React.FC<PageHeaderProps> = ({ title, description, icon: Icon, badges, actions, className }) => (
  <div className={cn("flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4", className)}>
    <div className="flex items-center gap-4 min-w-0">
      {Icon && (
        <span className="hidden sm:flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-soft via-sky-soft to-primary-soft text-primary shadow-card">
          <Icon className="h-6 w-6" />
        </span>
      )}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[22px] font-semibold text-ink tracking-tight leading-tight">{title}</h1>
          <Star className="h-4 w-4 text-ink-3" aria-hidden="true" />
          {badges}
        </div>
        {description && <p className="text-[13px] text-ink-2 mt-1">{description}</p>}
      </div>
    </div>
    {actions && <div className="flex items-center gap-2.5 shrink-0">{actions}</div>}
  </div>
);
