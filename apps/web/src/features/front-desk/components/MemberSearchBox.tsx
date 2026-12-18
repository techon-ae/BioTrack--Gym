import React, { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { Avatar, cn } from "@biometric/ui";
import { API_BASE_URL } from "@/lib/api-client";
import { useDebouncedValue } from "@/lib/useDebouncedValue";
import { membershipsApi, type MemberHit } from "@/features/memberships/services/memberships.service";
import { tr } from "@/i18n";

const MAX_HITS = 8;

const Face: React.FC<{ hit: MemberHit }> = ({ hit }) => {
  const [failed, setFailed] = useState(false);
  if (!hit.photoUpdatedAt || failed) return <Avatar name={hit.name} size="md" />;
  return (
    <img
      src={`${API_BASE_URL}/members/${hit.id}/photo?v=${new Date(hit.photoUpdatedAt).getTime()}`}
      alt=""
      onError={() => setFailed(true)}
      className="h-9 w-9 shrink-0 rounded-full object-cover"
    />
  );
};

interface MemberSearchBoxProps {
  onPick: (hit: MemberHit) => void;
}

/**
 * The desk's member lookup: always open, focused on arrival, results as you type.
 * A card reader types the card number and presses Enter, which picks the best match at once.
 */
export const MemberSearchBox: React.FC<MemberSearchBoxProps> = ({ onPick }) => {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const search = useDebouncedValue(text.trim(), 150);
  const hits = useQuery({
    queryKey: ["front-desk", "search", search],
    queryFn: () => membershipsApi.memberOptions(search, 1, MAX_HITS),
    // With nothing typed it lists the first members, so the desk can pick without searching.
    enabled: open || search.length > 0,
    staleTime: 15_000,
  });
  const rows = hits.data ?? [];

  useEffect(() => input.current?.focus(), []);
  useEffect(() => setActive(0), [search]);

  const pick = (hit: MemberHit) => {
    onPick(hit);
    setText("");
    setOpen(false);
    input.current?.focus();
  };

  const onKeyDown = async (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setText("");
      return setOpen(false);
    }
    if (e.key === "ArrowDown" && rows.length) {
      e.preventDefault();
      return setActive((i) => (i + 1) % rows.length);
    }
    if (e.key === "ArrowUp" && rows.length) {
      e.preventDefault();
      return setActive((i) => (i - 1 + rows.length) % rows.length);
    }
    if (e.key !== "Enter" || !text.trim()) return;
    e.preventDefault();
    // Asked again now, so a scan that ends in Enter does not wait for the typing delay.
    const fresh = !(rows.length && search === text.trim());
    const shown = fresh ? await membershipsApi.memberOptions(text.trim(), 1, MAX_HITS) : rows;
    if (!fresh) {
      // The person can see the list and its highlighted row.
      const seen = shown[Math.min(active, shown.length - 1)];
      if (seen) pick(seen);
      return;
    }
    // A scan ends in Enter before any list is shown: open someone only when it is surely them
    // (an exact card, User ID or member code, or the only match). A partial match could be a stranger.
    const top = shown[0];
    if (top && (top.exact || shown.length === 1)) pick(top);
  };

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
      <input
        ref={input}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        placeholder={tr("Search name, phone, member number or scan a card")}
        aria-label={tr("Find a member")}
        autoComplete="off"
        className="h-11 w-full rounded-xl border border-line bg-white ps-9 pe-9 text-sm text-ink outline-none transition placeholder:text-ink-3 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
      />
      {text && (
        <button
          type="button"
          aria-label={tr("Clear")}
          onClick={() => {
            setText("");
            input.current?.focus();
          }}
          className="absolute end-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-3 hover:bg-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      )}
      {(open || text.trim()) && (
        // Pressing a row must not blur the box first, or the list would close before the click lands.
        <ul onMouseDown={(e) => e.preventDefault()} className="absolute z-20 mt-1.5 max-h-96 w-full overflow-auto rounded-xl border border-line bg-white p-1 shadow-lg" role="listbox">
          {rows.length === 0 ? (
            <li className="px-3 py-3 text-sm text-ink-3">{hits.isFetching ? tr("Searching...") : tr("No member found")}</li>
          ) : (
            rows.map((h, i) => (
              <li key={h.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(h)}
                  className={cn("flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-start", i === active ? "bg-blue-50" : "hover:bg-slate-50")}
                >
                  <Face hit={h} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{h.name}</span>
                    <span className="block truncate text-xs text-ink-3">{[h.code, h.phone].filter(Boolean).join(" · ")}</span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
};
