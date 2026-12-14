import React, { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { uiText } from "./ui-text";

export interface BranchedMenuChild {
  value: string;
  label: string;
  /** An icon element, e.g. `<Clock className="h-4 w-4" />`. */
  icon?: ReactNode;
  /** Small pill on the right, e.g. a count. */
  badge?: ReactNode;
}

export interface BranchedMenuItem {
  label: string;
  /** Icon shown before a section heading. */
  icon?: ReactNode;
  value?: string;
  children?: BranchedMenuChild[];
}

export interface BranchedMenuProps {
  items: BranchedMenuItem[];
  /** Selected child (or top-level) value. Controlled. */
  active: string;
  /** Indexes of open sections. Leave out to let the menu keep its own. */
  open?: number[];
  defaultOpen?: number[];
  onSelect?: (value: string, item: BranchedMenuChild | BranchedMenuItem) => void;
  onToggle?: (index: number, open: boolean) => void;
  /** Text colour of the open section and active row. */
  color?: string;
  /** Colour of the line that draws to the active row, and the marker. */
  accentColor?: string;
  /** Colour of the resting lines. */
  lineColor?: string;
  rowHeight?: number;
  indent?: number;
  trunk?: number;
  radius?: number;
  lineWidth?: number;
  fontSize?: number;
  drawDuration?: number;
  foldDuration?: number;
  className?: string;
}

const PAD = 6;
const MARK = 16;

/**
 * Section list with a branching line: each open section draws a curved elbow to its
 * active row, and a small marker slides to the open section that holds the active page.
 * Respects reduced motion.
 */
export const BranchedMenu: React.FC<BranchedMenuProps> = ({
  items,
  active,
  open: openProp,
  defaultOpen = [],
  onSelect,
  onToggle,
  color = "#111827",
  accentColor = "var(--color-primary, #2563eb)",
  lineColor = "#d1d5db",
  rowHeight = 36,
  indent = 40,
  trunk = 14,
  radius = 10,
  lineWidth = 1.5,
  fontSize = 13,
  drawDuration = 400,
  foldDuration = 300,
  className = "",
}) => {
  const [ownOpen, setOwnOpen] = useState<Set<number>>(() => new Set(defaultOpen));
  const open = openProp ? new Set(openProp) : ownOpen;
  const navRef = useRef<HTMLElement>(null);
  const heads = useRef<(HTMLButtonElement | null)[]>([]);
  const markerRef = useRef<HTMLSpanElement>(null);

  const activeSection = items.findIndex((it) => it.children?.some((kid) => kid.value === active));
  const markerShown = activeSection >= 0 && open.has(activeSection);

  useLayoutEffect(() => {
    const place = (glide: boolean) => {
      const m = markerRef.current;
      const el = heads.current[activeSection];
      if (!m) return;
      const on = markerShown && el;
      if (!glide) m.style.transition = "none";
      if (on) m.style.top = `${el.offsetTop + (el.offsetHeight - MARK) / 2}px`;
      m.toggleAttribute("data-on", Boolean(on));
      if (!glide) {
        void m.offsetHeight;
        m.style.transition = "";
      }
    };
    place(true);
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) {
        first = false;
        return;
      }
      place(false);
    });
    if (navRef.current) ro.observe(navRef.current);
    return () => ro.disconnect();
  }, [activeSection, markerShown, items, fontSize, rowHeight]);

  const toggle = (i: number) => {
    const isOpen = !open.has(i);
    if (!openProp) {
      setOwnOpen((prev) => {
        const next = new Set(prev);
        if (isOpen) next.add(i);
        else next.delete(i);
        return next;
      });
    }
    onToggle?.(i, isOpen);
  };

  const r = Math.min(radius, rowHeight / 2 - 2);
  const endX = indent - 8;
  const rowY = (k: number) => PAD + k * rowHeight + rowHeight / 2;
  const branch = (k: number) => `M ${trunk} ${rowY(k) - r} A ${r} ${r} 0 0 0 ${trunk + r} ${rowY(k)} H ${endX}`;
  const reach = (k: number) => `M ${trunk} 0 V ${rowY(k) - r} A ${r} ${r} 0 0 0 ${trunk + r} ${rowY(k)} H ${endX}`;
  const length = (k: number) => rowY(k) - r + (Math.PI * r) / 2 + (endX - trunk - r);

  const stroke =
    "fill-none [stroke-width:var(--bm-line-w)] [stroke-linecap:round] [stroke-linejoin:round]";

  return (
    <nav
      ref={navRef}
      aria-label={uiText("Main")}
      className={`relative flex w-full flex-col gap-0.5 leading-[1.2] [color:var(--bm-ink)] [font-size:var(--bm-font)]${className ? ` ${className}` : ""}`}
      style={
        {
          "--bm-ink": color,
          "--bm-accent": accentColor,
          "--bm-line": lineColor,
          "--bm-font": `${fontSize}px`,
          "--bm-row": `${rowHeight}px`,
          "--bm-indent": `${indent}px`,
          "--bm-line-w": lineWidth,
          "--bm-draw": `${drawDuration}ms`,
          "--bm-muted": `color-mix(in srgb, ${color} 55%, transparent)`,
          "--bm-fold": `${foldDuration}ms`,
        } as CSSProperties
      }
    >
      <span
        ref={markerRef}
        className="hidden absolute -top-px start-0 z-[1] h-4 w-0.5 rounded-[1px] opacity-0 [background:var(--bm-accent)] [transition:top_220ms_cubic-bezier(0.23,1,0.32,1),opacity_150ms_ease] data-[on]:opacity-100 motion-reduce:[transition:opacity_150ms_ease]"
        aria-hidden="true"
      />
      {items.map((item, i) => {
        const kids = item.children;
        const isOpen = kids ? open.has(i) : false;
        const leafValue = item.value ?? item.label;
        const leafActive = !kids && leafValue === active;
        const bodyH = kids ? PAD * 2 + kids.length * rowHeight : 0;
        return (
          <div key={item.value ?? item.label} className="group/section flex flex-col" data-open={isOpen ? "" : undefined}>
            <button
              ref={(el) => {
                heads.current[i] = el;
              }}
              type="button"
              className="group/head m-0 flex w-full cursor-pointer items-center gap-2.5 rounded-full border border-transparent bg-transparent px-3 py-[9px] text-start font-medium outline-none [color:var(--bm-muted)] [font-size:var(--bm-font)] [-webkit-tap-highlight-color:transparent] [transition:color_200ms_ease,background-color_200ms_ease] hover:bg-row-hover hover:[color:var(--bm-ink)] group-data-[open]/section:[color:var(--bm-ink)] data-[active]:[color:var(--bm-ink)] data-[holds]:border-white data-[holds]:bg-white data-[holds]:shadow-card data-[holds]:[color:var(--bm-ink)] focus-visible:ring-2 focus-visible:ring-primary/30"
              aria-expanded={kids ? isOpen : undefined}
              aria-current={leafActive ? "page" : undefined}
              data-active={leafActive ? "" : undefined}
              // A closed section that holds the current page stays tinted so you can still find it.
              data-holds={kids && i === activeSection ? "" : undefined}
              onClick={() => (kids ? toggle(i) : onSelect?.(leafValue, item))}
            >
              {item.icon ? (
                <span className="inline-flex flex-none" aria-hidden="true">
                  {item.icon}
                </span>
              ) : null}
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {kids ? (
                <ChevronDown
                  aria-hidden="true"
                  className={`h-4 w-4 flex-none opacity-60 transition-transform duration-150 motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`}
                />
              ) : null}
            </button>
            {kids ? (
              <div className="grid [grid-template-rows:0fr] [transition:grid-template-rows_var(--bm-fold)_cubic-bezier(0.23,1,0.32,1)] group-data-[open]/section:[grid-template-rows:1fr] motion-reduce:transition-none">
                <div className="min-h-0 overflow-hidden">
                  <div className="relative box-border py-1.5" style={{ height: bodyH }}>
                    <svg
                      className="pointer-events-none absolute top-0 start-0 rtl:-scale-x-100 overflow-visible opacity-0 [transition:opacity_200ms_ease] group-data-[open]/section:opacity-100 group-data-[open]/section:[transition:opacity_250ms_ease_100ms]"
                      width={indent}
                      height={bodyH}
                      aria-hidden="true"
                    >
                      <path className={`${stroke} [stroke:var(--bm-line)]`} d={`M ${trunk} 0 V ${rowY(kids.length - 1) - r}`} />
                      {kids.map((kid, k) => (
                        <path key={kid.value} className={`${stroke} [stroke:var(--bm-line)]`} d={branch(k)} />
                      ))}
                      {kids.map((kid, k) => (
                        <path
                          key={kid.value}
                          className={`${stroke} [stroke:var(--bm-accent)] [transition:stroke-dashoffset_var(--bm-draw)_cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none`}
                          d={reach(k)}
                          style={{
                            strokeDasharray: length(k),
                            strokeDashoffset: kid.value === active ? 0 : length(k),
                          }}
                        />
                      ))}
                    </svg>
                    {kids.map((kid) => (
                      <button
                        key={kid.value}
                        type="button"
                        className="m-0 box-border flex cursor-pointer items-center gap-2 rounded-full border border-transparent bg-transparent py-0 ps-2.5 pe-2 text-start outline-none [height:var(--bm-row)] [margin-inline-start:calc(var(--bm-indent)-8px)] [width:calc(100%-var(--bm-indent)+8px)] [color:var(--bm-muted)] [-webkit-tap-highlight-color:transparent] [transition:color_200ms_ease,background-color_200ms_ease] hover:bg-row-hover hover:[color:var(--bm-ink)] data-[active]:border-transparent data-[active]:bg-primary data-[active]:font-medium data-[active]:shadow-card data-[active]:[color:#fff] focus-visible:ring-2 focus-visible:ring-primary/30"
                        aria-current={kid.value === active ? "page" : undefined}
                        data-active={kid.value === active ? "" : undefined}
                        tabIndex={isOpen ? 0 : -1}
                        onClick={() => onSelect?.(kid.value, kid)}
                      >
                        {kid.icon ? (
                          <span className="inline-flex flex-none" aria-hidden="true">
                            {kid.icon}
                          </span>
                        ) : null}
                        <span className="min-w-0 flex-1 truncate whitespace-nowrap">{kid.label}</span>
                        {kid.badge ? (
                          <span className="ms-auto flex-none rounded-full bg-white px-2 text-[11px] font-medium tabular-nums text-ink-2">
                            {kid.badge}
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
};
