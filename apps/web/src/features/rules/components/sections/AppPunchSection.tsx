import React from "react";
import { Globe, MapPin, PowerOff, RadioGroup, RadioGroupItem, cn, type LucideIcon } from "@biometric/ui";
import type { WebPunchMode } from "@biometric/shared";
import { RuleSection } from "../parts";
import type { SectionProps } from "./types";

const OPTIONS: { value: WebPunchMode; icon: LucideIcon; title: string; text: string }[] = [
  { value: "OFF", icon: PowerOff, title: "Off", text: "People punch on the machine only." },
  {
    value: "BRANCH_AREA",
    icon: MapPin,
    title: "Only at their branch",
    text: "A Clock in button in the app, accepted only inside the branch's punching area (set on the Branches page).",
  },
  {
    value: "ANYWHERE",
    icon: Globe,
    title: "Anywhere",
    text: "For drivers and field staff. Accepted from any place; where they were is saved with each punch.",
  },
];

/** Who may punch from the app (web clock-in), and where from. */
export const AppPunchSection: React.FC<SectionProps> = ({ draft, update, readOnly }) => (
  <RuleSection
    id="app-punch"
    title="Punching from the app"
    description="Lets people clock in and out on their phone or computer. The server's clock is used, never the phone's. Give it to a few people with a personal rule set."
  >
    <RadioGroup
      value={draft.webPunch}
      onValueChange={(v) => update({ webPunch: v as WebPunchMode })}
      disabled={readOnly}
      aria-label="Punching from the app"
      className="grid gap-2 sm:grid-cols-3"
    >
      {OPTIONS.map(({ value, icon: Icon, title, text }) => (
        <RadioGroupItem
          key={value}
          value={value}
          className={cn(
            "flex h-full flex-col items-start gap-1.5 rounded-xl border border-slate-200 bg-white p-3.5 text-left",
            "data-[state=checked]:border-blue-500 data-[state=checked]:bg-blue-50/60 data-[state=checked]:ring-1 data-[state=checked]:ring-blue-500",
            "disabled:cursor-not-allowed"
          )}
        >
          <span className="flex items-center gap-2 text-sm font-medium text-slate-900">
            <Icon className="h-4 w-4 text-slate-500" aria-hidden="true" />
            {title}
          </span>
          <span className="text-xs leading-relaxed text-slate-500">{text}</span>
        </RadioGroupItem>
      ))}
    </RadioGroup>
  </RuleSection>
);
