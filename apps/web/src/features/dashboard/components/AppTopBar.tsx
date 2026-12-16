import React from "react";
import { ArrowLeft, Volume2, VolumeX } from "lucide-react";
import { Breadcrumb, toast, type BreadcrumbItem } from "@biometric/ui";
import { LiveClock } from "./LiveClock";
import { GlobalSearch, type GlobalSearchProps } from "./GlobalSearch";
import { useT } from "../../../i18n";
import { LanguageSwitch } from "../../../i18n/LanguageSwitch";

interface AppTopBarProps {
  crumbs: BreadcrumbItem[];
  onHome: () => void;
  /** Shows a round back button before the breadcrumb (a page opened from a list). */
  back?: { label: string; onClick: () => void };
  /** Company-wide search; left out for the member portal. */
  search?: GlobalSearchProps;
  soundEnabled: boolean;
  onToggleSound: () => void;
  /** The notification bell, for people who handle requests. */
  notifications?: React.ReactNode;
  /** The page's main action (for example "Register member"). */
  actions?: React.ReactNode;
}

/** The thin bar at the top of the content: breadcrumb on the left, search, clock and the page action on the right. */
export const AppTopBar: React.FC<AppTopBarProps> = ({
  crumbs,
  onHome,
  back,
  search,
  soundEnabled,
  onToggleSound,
  notifications,
  actions,
}) => {
  const t = useT();
  return (
    <header className="flex h-16 shrink-0 items-center gap-3 px-6 lg:px-8">
      {back && (
        <button
          type="button"
          onClick={back.onClick}
          aria-label={back.label}
          title={back.label}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-card transition-all hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <ArrowLeft className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
      )}
      <Breadcrumb items={crumbs} onHome={onHome} className="min-w-0 flex-1" />

      {search && <GlobalSearch {...search} />}

      <div className="hidden shrink-0 whitespace-nowrap 2xl:block">
        <LiveClock />
      </div>

      <LanguageSwitch />

      <button
        onClick={() => {
          onToggleSound();
          toast.info(t(soundEnabled ? "Punch chime muted" : "Punch chime enabled"));
        }}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-ink shadow-card transition-all hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        title={t(soundEnabled ? "Mute punch chime" : "Enable punch chime")}
        aria-label={t(soundEnabled ? "Mute punch chime" : "Enable punch chime")}
      >
        {soundEnabled ? <Volume2 className="h-[18px] w-[18px]" /> : <VolumeX className="h-[18px] w-[18px]" />}
      </button>

      {notifications}

      {actions && <div className="flex shrink-0 items-center gap-2 [&_button]:whitespace-nowrap">{actions}</div>}
    </header>
  );
};
