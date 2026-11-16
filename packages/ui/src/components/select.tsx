import React, { Children, isValidElement, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "../utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

type Item =
  | { kind: "option"; value: string; label: React.ReactNode; text: string; disabled: boolean }
  | { kind: "group"; label: string };

const textOf = (node: React.ReactNode): string => {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf((node.props as { children?: React.ReactNode }).children);
  return "";
};

/** Reads `<option>` and `<optgroup>` children (also inside fragments and arrays) into a flat list. */
function collect(children: React.ReactNode, out: Item[]) {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const p = child.props as { value?: unknown; children?: React.ReactNode; disabled?: boolean; label?: unknown };
    if (child.type === "option") {
      const text = textOf(p.children);
      out.push({ kind: "option", value: p.value !== undefined ? String(p.value) : text, label: p.children, text, disabled: Boolean(p.disabled) });
    } else if (child.type === "optgroup") {
      out.push({ kind: "group", label: String(p.label ?? "") });
      collect(p.children, out);
    } else if (child.type === React.Fragment) {
      collect(p.children, out);
    }
  });
}

/** More options than this adds a search box to the list. */
const SEARCH_FROM = 10;

export interface SelectBaseProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "size" | "multiple"> {
  /** "field" is a form control, "compact" a small filter. */
  variant?: "field" | "compact";
  dark?: boolean;
}

/**
 * The dropdown behind `Select` and `FilterSelect`. It is written like a native select (the same
 * `<option>` children, `value`, `onChange(e)` with `e.target.value`, `required`, `disabled`), but opens
 * a styled list: a check mark on the chosen row, groups, disabled rows, and a search box for long lists.
 */
export const SelectBase: React.FC<SelectBaseProps> = ({
  variant = "field",
  dark = false,
  value,
  defaultValue,
  onChange,
  children,
  className,
  id,
  name,
  required,
  disabled,
  ...rest
}) => {
  const [open, setOpen] = useState(false);
  const [inner, setInner] = useState(String(defaultValue ?? ""));
  const [query, setQuery] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const items: Item[] = [];
  collect(children, items);
  const options = items.filter((i): i is Extract<Item, { kind: "option" }> => i.kind === "option");

  const controlled = value !== undefined;
  const raw = controlled ? String(value) : inner;
  // A native select with nothing chosen shows its first option.
  const current = !controlled && defaultValue === undefined && !options.some((o) => o.value === raw) ? (options[0]?.value ?? "") : raw;
  const selected = options.find((o) => o.value === current);
  const showSearch = options.length > SEARCH_FROM;
  const q = query.trim().toLowerCase();
  const visible = items.filter((i) => (i.kind === "option" ? !q || i.text.toLowerCase().includes(q) : !q));

  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  const choose = (o: Extract<Item, { kind: "option" }>) => {
    if (o.disabled) return;
    if (!controlled) setInner(o.value);
    const target = { value: o.value, name: name ?? "", id: id ?? "" };
    onChange?.({ target, currentTarget: target, type: "change" } as unknown as React.ChangeEvent<HTMLSelectElement>);
    setOpen(false);
  };

  const move = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const rows = [...(listRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
    if (rows.length === 0) return;
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === "ArrowDown" ? (at + 1) % rows.length : (at - 1 + rows.length) % rows.length;
    rows[next].focus();
  };

  const compact = variant === "compact";
  const trigger = cn(
    "flex items-center justify-between gap-2 border text-left transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60",
    compact ? "h-8 rounded-xl pl-4 pr-3 text-[13px] font-medium" : "h-10 w-full rounded-xl px-4 text-sm",
    dark
      ? "border-slate-700 bg-slate-950 text-slate-100 focus:border-blue-500 focus:ring-blue-500"
      : "border-line bg-white text-ink focus:border-primary focus:ring-primary/20" + (compact ? " hover:bg-row-hover" : ""),
    className
  );
  const rowBase = "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40";

  return (
    <Popover open={open && !disabled} onOpenChange={setOpen}>
      <div className={cn("relative", compact ? "inline-flex" : "w-full")}>
        <PopoverTrigger asChild>
          <button
            type="button"
            id={id}
            disabled={disabled}
            className={trigger}
            aria-haspopup="listbox"
            {...(rest as React.ButtonHTMLAttributes<HTMLButtonElement>)}
          >
            <span className={cn("truncate", (!selected || selected.value === "") && (dark ? "text-slate-500" : "text-ink-3"))}>
              {selected ? selected.label : ""}
            </span>
            <ChevronDown className={cn("shrink-0 text-slate-400 transition-transform", compact ? "h-3.5 w-3.5" : "h-4 w-4", open && "rotate-180")} aria-hidden="true" />
          </button>
        </PopoverTrigger>
        {/* Lets the browser's own "required" check work with the custom list. */}
        <input
          tabIndex={-1}
          aria-hidden="true"
          name={name}
          required={required}
          value={current}
          onChange={() => undefined}
          className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
        />
      </div>
      <PopoverContent
        dark={dark}
        align="start"
        className={cn("w-[var(--radix-popover-trigger-width)] overflow-hidden rounded-2xl p-1.5", compact ? "min-w-44" : "min-w-40")}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          if (showSearch) searchRef.current?.focus();
          else (listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]') ?? listRef.current?.querySelector<HTMLElement>("button:not(:disabled)"))?.focus();
        }}
      >
        {showSearch && (
          <div className="relative mb-1.5">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") move(e);
              }}
              placeholder="Search..."
              className={cn(
                "h-8 w-full rounded-lg border pl-8 pr-2 text-xs focus:outline-none focus:ring-2",
                dark ? "border-slate-700 bg-slate-950 text-slate-100 focus:ring-blue-500" : "border-slate-200 bg-white text-slate-800 focus:ring-primary/20"
              )}
            />
          </div>
        )}
        <div ref={listRef} onKeyDown={move} role="listbox" className="max-h-64 space-y-0.5 overflow-y-auto">
          {visible.map((item, i) =>
            item.kind === "group" ? (
              <p key={`g${i}`} className={cn("px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide", dark ? "text-slate-400" : "text-slate-500")}>
                {item.label}
              </p>
            ) : (
              <button
                key={`${item.value}-${i}`}
                type="button"
                role="option"
                aria-selected={item.value === current}
                disabled={item.disabled}
                onClick={() => choose(item)}
                className={cn(
                  rowBase,
                  item.disabled && "cursor-not-allowed opacity-40",
                  item.value === current
                    ? dark
                      ? "bg-slate-800 font-semibold text-white"
                      : "bg-primary/10 font-semibold text-primary"
                    : item.disabled
                      ? ""
                      : dark
                        ? "text-slate-200 hover:bg-slate-800"
                        : "text-slate-700 hover:bg-slate-100",
                  item.value === "" && item.value !== current && (dark ? "text-slate-400" : "text-slate-500")
                )}
              >
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.value === current && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
              </button>
            )
          )}
          {visible.every((i) => i.kind === "group") && <p className="px-3 py-3 text-center text-xs text-slate-400">{options.length === 0 ? "Nothing to choose." : "No matches."}</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
};

export interface SelectProps extends Omit<SelectBaseProps, "variant"> {
  label?: string;
  error?: string;
}

/** A form dropdown with an optional label and error line. Use `<option>` children, like a native select. */
export const Select: React.FC<SelectProps> = ({ label, error, id, dark = false, ...props }) => {
  const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={selectId} className={cn("mb-1.5 block text-xs font-medium", dark ? "text-slate-300" : "text-ink-2")}>
          {label}
        </label>
      )}
      <SelectBase id={selectId} dark={dark} variant="field" {...props} />
      {error && <p className="mt-1.5 text-xs font-medium text-rose-500">{error}</p>}
    </div>
  );
};
