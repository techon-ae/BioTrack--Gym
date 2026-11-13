import React from "react";
import { cn } from "@biometric/ui";
import type { PinMachines } from "@biometric/shared";

const TONE = {
  done: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  waiting: "bg-amber-50 text-amber-800 ring-amber-200",
  problem: "bg-rose-50 text-rose-800 ring-rose-200",
  none: "bg-slate-100 text-slate-600 ring-slate-200",
} as const;

const DOT = { done: "bg-emerald-500", waiting: "bg-amber-500", problem: "bg-rose-500", none: "bg-slate-400" } as const;

/** Where a person stands on the machines of their branch, in words (colour is never the only signal). */
export function machinesStatus(m: PinMachines): { tone: keyof typeof TONE; text: string; hint: string } {
  if (m.total === 0) {
    return {
      tone: "none",
      text: "Not sent",
      hint: "No machine in this person's branch receives employees. Switch it on in the Machines tab, or add them on the machine.",
    };
  }
  if (m.failed + m.unsupported > 0) {
    return { tone: "problem", text: `Problem on ${m.failed + m.unsupported} of ${m.total}`, hint: m.problem ?? "A machine refused it." };
  }
  if (m.waiting > 0) {
    return {
      tone: "waiting",
      text: `Sending (${m.done} of ${m.total})`,
      hint: "Waiting for the machine to connect and confirm. This usually takes under a minute.",
    };
  }
  return { tone: "done", text: `On ${m.done} of ${m.total} machine${m.total === 1 ? "" : "s"}`, hint: "Every machine confirmed it." };
}

export const MachinesBadge: React.FC<{ machines: PinMachines }> = ({ machines }) => {
  const s = machinesStatus(machines);
  return (
    <span
      title={s.hint}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        TONE[s.tone]
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", DOT[s.tone])} aria-hidden="true" />
      {s.text}
    </span>
  );
};

/** A PIN as people read it on a keypad: monospaced digits in a soft box. */
export const PinText: React.FC<{ pin: string; className?: string }> = ({ pin, className }) => (
  <span className={cn("rounded-md bg-slate-100 px-2 py-0.5 font-mono text-sm tracking-wider text-slate-900", className)}>
    {pin}
  </span>
);

/** "10 Nov, 09:05" in the viewer's own time. */
export const shortDateTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
