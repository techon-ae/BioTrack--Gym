import React from "react";
import { ArrowRight, Plus } from "lucide-react";
import { Button } from "@biometric/ui";
import { formatDuration, type RowRights } from "./shared";

/** What the signed-in person may do in one step. */
export interface SectionRights extends RowRights {
  canCreate: boolean;
}

/** The next step, offered once the current one has something in it. */
export interface NextStep {
  label: string;
  go: () => void;
}

/**
 * One step of the Shifts page as a single card: what it is and its actions on top, an
 * optional toolbar (search, filters), then the list. Same card look as the rest of the app.
 */
export const SectionPanel: React.FC<{
  /** id of the heading, for aria-labelledby. */
  id: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
  toolbar?: React.ReactNode;
  children: React.ReactNode;
}> = ({ id, title, description, actions, toolbar, children }) => (
  <section aria-labelledby={id} className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <h2 id={id} className="text-base font-semibold text-slate-900">
          {title}
        </h2>
        <p className="mt-0.5 max-w-2xl text-sm text-slate-500">{description}</p>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
    {toolbar && <div className="border-t border-slate-100 px-5 py-3">{toolbar}</div>}
    <div className="border-t border-slate-200/80">{children}</div>
  </section>
);

/** The step's actions: the main "Add" button, and "Next" once there is at least one item. */
export const SectionActions: React.FC<{
  addLabel?: string;
  onAdd?: () => void;
  canCreate: boolean;
  next?: NextStep;
  hasItems: boolean;
}> = ({ addLabel, onAdd, canCreate, next, hasItems }) => (
  <>
    {next && hasItems && (
      <Button variant="outline" size="sm" onClick={next.go} className="gap-1.5">
        Next: {next.label}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    )}
    {addLabel && onAdd && canCreate && (
      <Button variant="primary" size="sm" onClick={onAdd} className="gap-1.5">
        <Plus className="h-4 w-4" aria-hidden="true" />
        {addLabel}
      </Button>
    )}
  </>
);

/** Time at work, break time and worked time for a set of working hours, updated as they change. */
export const HoursSummary: React.FC<{ total: number; breaks: number }> = ({ total, breaks }) => (
  <dl className="grid grid-cols-3 divide-x divide-slate-200 rounded-lg bg-slate-50 py-2.5 text-center" aria-live="polite">
    <div>
      <dt className="text-xs text-slate-500">At work</dt>
      <dd className="text-sm font-semibold tabular-nums text-slate-900">{formatDuration(total)}</dd>
    </div>
    <div>
      <dt className="text-xs text-slate-500">Breaks</dt>
      <dd className="text-sm font-semibold tabular-nums text-slate-900">{breaks ? formatDuration(breaks) : "None"}</dd>
    </div>
    <div>
      <dt className="text-xs text-slate-500">Worked</dt>
      <dd className="text-sm font-semibold tabular-nums text-blue-700">{formatDuration(total - breaks)}</dd>
    </div>
  </dl>
);

/** The dialog footer every shift form uses: Cancel, then the main action. */
export const FormFooter: React.FC<{ onCancel: () => void; saving: boolean; submitLabel: string; savingLabel?: string }> = ({
  onCancel,
  saving,
  submitLabel,
  savingLabel = "Saving...",
}) => (
  <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
    <Button variant="outline" size="sm" type="button" onClick={onCancel}>
      Cancel
    </Button>
    <Button variant="primary" size="sm" type="submit" isLoading={saving}>
      {saving ? savingLabel : submitLabel}
    </Button>
  </div>
);
