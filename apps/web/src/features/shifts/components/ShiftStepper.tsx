import React, { useEffect, useRef } from "react";
import { Check, type LucideIcon } from "lucide-react";
import { cn } from "@biometric/ui";

export interface StepView {
  id: string;
  label: string;
  /** Short status under the label: "2 time tables", "Optional", "None yet". */
  status: string;
  /** The step already has what it needs (check mark, and a filled line to the next step). */
  done: boolean;
  /** Shown instead of the number for a step that is only looked at, never "done" (Preview). */
  icon?: LucideIcon;
}

/**
 * The setup path across the top of the Shifts page: numbered steps joined by a line that
 * fills in as each step is set up, so it is clear what is done and what comes next. Every
 * step can be opened at any time.
 */
export const ShiftStepper: React.FC<{
  steps: StepView[];
  current: string;
  onSelect: (id: string) => void;
}> = ({ steps, current, onSelect }) => {
  // On narrow screens the steps scroll sideways: keep the open one in view. Only the step bar is
  // scrolled sideways (scrollIntoView on the step would also shift the page's clipped containers on
  // a phone); the bar itself is brought into view, for example after "Open Assignments" lower down.
  const navRef = useRef<HTMLElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const nav = navRef.current;
    const step = activeRef.current;
    if (!nav || !step) return;
    const bar = nav.getBoundingClientRect();
    const box = step.getBoundingClientRect();
    if (box.left < bar.left) nav.scrollLeft -= bar.left - box.left + 8;
    else if (box.right > bar.right) nav.scrollLeft += box.right - bar.right + 8;
    nav.scrollIntoView({ block: "nearest" });
  }, [current]);

  return (
    // relative: the screen-reader labels inside are absolutely positioned and must be clipped by this
    // scroll area, or on a phone they widen the whole page.
    <nav ref={navRef} aria-label="Shift setup steps" className="relative overflow-x-auto rounded-xl border border-slate-200/80 bg-white px-2 py-3 shadow-sm">
      <ol className="flex min-w-160">
        {steps.map((s, index) => {
          const active = s.id === current;
          const last = index === steps.length - 1;
          return (
            <li key={s.id} className="min-w-0 flex-1">
              <button
                ref={active ? activeRef : undefined}
                type="button"
                onClick={() => onSelect(s.id)}
                aria-current={active ? "step" : undefined}
                className={cn(
                  "group flex w-full flex-col gap-2 rounded-lg px-3 py-2 text-left transition-colors",
                  "hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                )}
              >
                <span className="flex w-full items-center" aria-hidden="true">
                  <span
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-colors",
                      s.done
                        ? "bg-blue-600 text-white"
                        : active
                          ? "border-2 border-blue-600 bg-white text-blue-700"
                          : "border border-slate-300 bg-white text-slate-500 group-hover:border-slate-400"
                    )}
                  >
                    {s.done ? <Check className="h-4 w-4" strokeWidth={3} /> : s.icon ? <s.icon className="h-4 w-4" /> : index + 1}
                  </span>
                  {!last && (
                    <span className={cn("ml-3 h-0.5 flex-1 rounded-full", s.done ? "bg-blue-500" : "bg-slate-200")} />
                  )}
                </span>
                <span className="min-w-0 pr-2">
                  <span className={cn("block truncate text-sm font-semibold", active ? "text-blue-700" : "text-slate-800")}>
                    {s.label}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    <span className="sr-only">{s.done ? "Done. " : ""}</span>
                    {s.status}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
