import React, { useRef } from "react";
import { FormField, Textarea } from "@biometric/ui";
import { tr } from "@/i18n";
import { MAX_TEMPLATE_LENGTH, TEMPLATE_LABELS, TEMPLATE_TAGS, previewTemplate } from "../lib/templates";
import type { TemplateKey } from "../services/settings.types";

interface TemplateEditorProps {
  name: TemplateKey;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

/** One message template: a text box, buttons that insert the ~Words~, and what the member will read. */
export const TemplateEditor: React.FC<TemplateEditorProps> = ({ name, value, onChange, error }) => {
  const box = useRef<HTMLTextAreaElement>(null);
  const label = TEMPLATE_LABELS[name];

  /** Puts the word where the cursor is (or at the end). */
  const insert = (tag: string) => {
    const el = box.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    onChange(value.slice(0, start) + tag + value.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + tag.length, start + tag.length);
    });
  };

  return (
    <div className="space-y-2 rounded-xl border border-line p-4">
      <FormField label={tr(label.title)} hint={tr(label.hint)} error={error ? tr(error) : undefined} htmlFor={`template-${name}`}>
        <Textarea id={`template-${name}`} ref={box} value={value} onChange={(e) => onChange(e.target.value)} error={Boolean(error)} maxLength={MAX_TEMPLATE_LENGTH + 200} />
      </FormField>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[12px] text-ink-3">{tr("Insert:")}</span>
        {TEMPLATE_TAGS.map((t) => (
          <button
            key={t.tag}
            type="button"
            title={tr(t.label)}
            onClick={() => insert(t.tag)}
            className="rounded-lg border border-line bg-white px-2 py-1 font-mono text-[12px] text-ink-2 hover:border-primary hover:text-primary"
          >
            {t.tag}
          </button>
        ))}
        <span className="ms-auto text-[12px] tabular-nums text-ink-3">
          {value.length}/{MAX_TEMPLATE_LENGTH}
        </span>
      </div>
      <div className="rounded-xl bg-emerald-50 px-3 py-2 text-[13px] text-ink">
        <span className="mb-0.5 block text-[11px] font-semibold uppercase tracking-wide text-ink-3">{tr("What the member reads")}</span>
        <span className="whitespace-pre-wrap">{previewTemplate(value)}</span>
      </div>
    </div>
  );
};
