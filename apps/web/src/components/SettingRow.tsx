import React from "react";
import { ChevronRight } from "lucide-react";

type Icon = React.ComponentType<{ className?: string }>;

/** A titled white panel holding one setting per line. */
export const SettingsPanel: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section aria-label={title} className="overflow-hidden rounded-3xl bg-white shadow-card">
    <h2 className="px-5 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-ink-3">{title}</h2>
    <div className="divide-y divide-line">{children}</div>
  </section>
);

interface SettingRowProps {
  icon: Icon;
  title: string;
  description: React.ReactNode;
  /** A live fact on the right of a row that opens a page, e.g. "5 active". */
  value?: string;
  /** Makes the whole row open something. */
  onOpen?: () => void;
  /** A control changed right here (a switch, a list); left out on rows that open a page. */
  control?: React.ReactNode;
  /** Id of that control, so the title names it. */
  controlId?: string;
}

/** One setting: what it is on the left, its value or control on the right. */
export const SettingRow: React.FC<SettingRowProps> = ({ icon: RowIcon, title, description, value, onOpen, control, controlId }) => {
  const body = (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary" aria-hidden="true">
        <RowIcon className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        {controlId ? (
          <label htmlFor={controlId} className="block text-sm font-semibold text-ink">
            {title}
          </label>
        ) : (
          <span className="block text-sm font-semibold text-ink">{title}</span>
        )}
        <span className="mt-0.5 block text-xs leading-relaxed text-ink-2">{description}</span>
      </span>
    </>
  );

  if (!onOpen) {
    return (
      <div className="flex flex-wrap items-center gap-4 px-5 py-4 sm:flex-nowrap">
        {body}
        <div className="flex shrink-0 items-center gap-2">{control}</div>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full items-center gap-4 px-5 py-4 text-start transition-colors hover:bg-row-hover focus:outline-none focus-visible:bg-primary-soft"
    >
      {body}
      {value && <span className="shrink-0 text-xs font-medium tabular-nums text-ink-2">{value}</span>}
      <ChevronRight className="h-4 w-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transition-none" aria-hidden="true" />
    </button>
  );
};
