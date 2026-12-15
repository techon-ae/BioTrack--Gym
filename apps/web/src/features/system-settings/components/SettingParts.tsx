import React from "react";
import { Info } from "lucide-react";
import { Button, Switch } from "@biometric/ui";
import { tr } from "@/i18n";

/** One on/off rule: what it does on the left, the switch on the right. */
export const SettingSwitchRow: React.FC<{
  title: string;
  description?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}> = ({ title, description, checked, onChange, disabled }) => (
  <div className="flex items-center justify-between gap-6 py-3">
    <div className="min-w-0">
      <div className="text-[14px] font-medium text-ink">{title}</div>
      {description && <div className="mt-0.5 text-[13px] text-ink-3">{description}</div>}
    </div>
    <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={title} />
  </div>
);

/** A titled block of settings. */
export const SettingSection: React.FC<{ title: string; description?: string; children: React.ReactNode }> = ({ title, description, children }) => (
  <section className="space-y-3">
    <div>
      <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
      {description && <p className="mt-0.5 text-[13px] text-ink-3">{description}</p>}
    </div>
    {children}
  </section>
);

/** Tells the person that these options are kept in this browser only (the server has no place for them yet). */
export const LocalOnlyNotice: React.FC = () => (
  <div className="flex items-start gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-[13px] text-ink-2" role="note">
    <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
    <span>{tr("These options are kept in this browser only for now. Nothing is sent to the server or enforced.")}</span>
  </div>
);

/** Appears while there are unsaved edits. */
export const SaveBar: React.FC<{ visible: boolean; saving: boolean; onSave: () => void; onDiscard: () => void }> = ({ visible, saving, onSave, onDiscard }) =>
  visible ? (
    <div className="sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 shadow-card" role="status">
      <span className="text-[13px] font-medium text-ink-2">{tr("You have unsaved changes.")}</span>
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onDiscard} disabled={saving}>
          {tr("Discard")}
        </Button>
        <Button size="sm" onClick={onSave} disabled={saving}>
          {saving ? tr("Saving...") : tr("Save changes")}
        </Button>
      </div>
    </div>
  ) : null;

/** "5" -> 5, "" -> null (an empty number box). */
export const numberOrNull = (text: string): number | null => (text.trim() === "" ? null : Number(text));
