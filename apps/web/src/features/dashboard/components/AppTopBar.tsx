import React, { useEffect, useRef } from "react";
import { Search, Volume2, VolumeX, X } from "lucide-react";
import { Breadcrumb, toast, type BreadcrumbItem } from "@biometric/ui";
import { LiveClock } from "./LiveClock";

interface AppTopBarProps {
  crumbs: BreadcrumbItem[];
  onHome: () => void;
  /** Company-wide search; hidden when `showSearch` is false (employee portal). */
  showSearch: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  /** The page's main action (for example "Register employee"). */
  actions?: React.ReactNode;
}

/** The thin bar at the top of the content: breadcrumb on the left, search, clock and the page action on the right. */
export const AppTopBar: React.FC<AppTopBarProps> = ({
  crumbs,
  onHome,
  showSearch,
  searchQuery,
  onSearchChange,
  soundEnabled,
  onToggleSound,
  actions,
}) => {
  const searchRef = useRef<HTMLInputElement>(null);

  // Ctrl/Cmd + K focuses the search box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <header className="flex h-[72px] shrink-0 items-center gap-3 px-6 lg:px-8">
      <Breadcrumb items={crumbs} onHome={onHome} className="flex-1" />

      {showSearch && (
        <div className="relative hidden md:block">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" aria-hidden="true" />
          <input
            ref={searchRef}
            type="text"
            placeholder="Search staff, punches, devices"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="h-10 w-72 rounded-full border border-transparent bg-white pl-10 pr-16 text-[13px] text-ink shadow-card placeholder:text-ink-2 focus:outline-none focus:ring-2 focus:ring-primary/15"
          />
          {searchQuery ? (
            <button
              onClick={() => onSearchChange("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-3 hover:text-ink"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-line bg-white px-1.5 py-0.5 text-[10px] font-medium text-ink-3">Ctrl K</kbd>
          )}
        </div>
      )}

      <div className="hidden xl:block">
        <LiveClock />
      </div>

      <button
        onClick={() => {
          onToggleSound();
          toast.info(soundEnabled ? "Punch chime muted" : "Punch chime enabled");
        }}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-ink shadow-card transition-all hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        title={soundEnabled ? "Mute punch chime" : "Enable punch chime"}
        aria-label={soundEnabled ? "Mute punch chime" : "Enable punch chime"}
      >
        {soundEnabled ? <Volume2 className="h-[18px] w-[18px]" /> : <VolumeX className="h-[18px] w-[18px]" />}
      </button>

      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
};
