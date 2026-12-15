import React from "react";
import { cn } from "../utils";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
}

/** A multi-line text box that looks like `Input`. Wrap it in `FormField` for a label. */
export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(({ error, className, rows = 4, ...props }, ref) => (
  <textarea
    ref={ref}
    rows={rows}
    className={cn(
      "w-full rounded-xl border bg-white px-4 py-2.5 text-sm text-ink transition-colors placeholder:text-ink-3 focus:outline-none focus:ring-2",
      error ? "border-rose-400 focus:ring-rose-400" : "border-line focus:border-primary focus:ring-primary/20",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";
