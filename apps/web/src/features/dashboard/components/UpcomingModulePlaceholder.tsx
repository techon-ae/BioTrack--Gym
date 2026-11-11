import React from "react";
import { ArrowLeft, Hourglass } from "lucide-react";
import { Button, Card } from "@biometric/ui";

interface UpcomingModulePlaceholderProps {
  tabId: string;
  /** The page title, same as the header and the sidebar. */
  title: string;
  /** Plain Employee login: wording about their own records. */
  employeePortal: boolean;
  onNavigateHome: () => void;
  /** Somewhere useful to go meanwhile (left out when the person cannot open it). */
  related?: { label: string; onClick: () => void };
}

/** What each unfinished page will do, in one honest sentence. */
const PLANNED: Record<string, { team: string; self: string }> = {
  pins: {
    team: "You will be able to see and change the PIN each employee types on the devices.",
    self: "You will be able to see the PIN you use on the devices.",
  },
  daily: {
    team: "You will see who was present, late, absent or on leave each day, worked out from punches, shifts and rules.",
    self: "You will see your own days here: hours worked, late arrivals and leave.",
  },
  breaks: {
    team: "Break rules will live here. Breaks used in working hours are already set up on the Shifts page.",
    self: "Your break times will show here.",
  },
  shifts: {
    team: "Shift details will show here.",
    self: "You will see which shift you work each day and its hours.",
  },
};

/** Shown for pages that are planned but not built yet. Says so plainly and offers a way on. */
export const UpcomingModulePlaceholder: React.FC<UpcomingModulePlaceholderProps> = ({
  tabId,
  title,
  employeePortal,
  onNavigateHome,
  related,
}) => {
  const planned = PLANNED[tabId];
  const description = planned ? (employeePortal ? planned.self : planned.team) : "This page is being built.";

  return (
    <Card className="mx-auto max-w-xl border border-slate-200 bg-white p-8 text-center sm:p-10">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
        <Hourglass className="h-6 w-6" aria-hidden="true" />
      </span>
      <h2 className="mt-4 text-lg font-semibold text-slate-900">{title} is coming soon</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-500">{description}</p>
      <div className="mt-6 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
        {related && (
          <Button variant="primary" size="sm" onClick={related.onClick} className="text-xs">
            {related.label}
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={onNavigateHome} className="gap-1.5 text-xs">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to dashboard
        </Button>
      </div>
    </Card>
  );
};
