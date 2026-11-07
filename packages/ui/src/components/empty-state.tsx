import React from "react";
import { cn } from "../utils";

export interface EmptyStateProps {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  /** Optional call to action, usually a <Button />. */
  action?: React.ReactNode;
  className?: string;
}

/** Centered placeholder for lists and panels with nothing to show. */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  action,
  className,
}) => (
  <div className={cn("flex flex-col items-center text-center px-5 py-12", className)}>
    {Icon && (
      <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
        <Icon className="w-5 h-5" />
      </div>
    )}
    <p className="mt-3 text-sm font-medium text-slate-900">{title}</p>
    {description && <p className="mt-1 text-xs text-slate-500 max-w-xs">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);
