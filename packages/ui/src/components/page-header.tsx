import React from "react";
import { ArrowLeft, Star } from "lucide-react";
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
  /** Shows a round back button before the icon. */
  onBack?: () => void;
  backLabel?: string;
}

/** Standard page title row: icon tile, title with star, muted subtitle; actions on the right if any. */
export const PageHeader: React.FC<PageHeaderProps> = ({ title, description, icon: Icon, badges, actions, className, onBack, backLabel = "Back" }) => (
  <div className={cn("flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4", className)}>
    <div className="flex items-center gap-4 min-w-0">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          title={backLabel}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-card transition-colors hover:bg-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      {Icon && (
        <span className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-soft via-sky-soft to-primary-soft text-primary shadow-card">
          <Icon className="h-5 w-5" />
        </span>
      )}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold text-ink tracking-tight leading-tight">{title}</h1>
          <Star className="h-4 w-4 text-ink-3" aria-hidden="true" />
          {badges}
        </div>
        {description && <p className="text-xs text-ink-2 mt-1">{description}</p>}
      </div>
    </div>
    {actions && <div className="flex items-center gap-2.5 shrink-0">{actions}</div>}
  </div>
);
