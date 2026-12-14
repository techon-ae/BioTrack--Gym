import React from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@biometric/ui";
import { useDirection, useT } from "../../../i18n";
import type { NavSection } from "./DashboardSidebar";

interface SidebarNavGroupProps {
  section: NavSection;
  activeTab: string;
  onTabChange: (tab: string) => void;
}

/**
 * One section of the collapsed (icons only) sidebar: its icon opens a flyout with the
 * section's pages. The expanded sidebar uses BranchedMenu instead.
 */
export const SidebarNavGroup: React.FC<SidebarNavGroupProps> = ({ section, activeTab, onTabChange }) => {
  const { category, icon: SectionIcon, items } = section;
  const t = useT();
  const side = useDirection() === "rtl" ? "left" : "right";
  const hasActiveItem = items.some((item) => item.id === activeTab);

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        title={t(category)}
        aria-label={t(category)}
        className={`flex w-full items-center justify-center rounded-lg py-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
          hasActiveItem ? "bg-blue-50 text-blue-600" : "text-slate-400 hover:bg-slate-50 hover:text-slate-600"
        }`}
      >
        <SectionIcon className="h-[18px] w-[18px]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side={side} align="start" sideOffset={10} collisionPadding={12} className="w-56">
        <DropdownMenuLabel>{t(category)}</DropdownMenuLabel>
        {items.map(({ id, label, count, icon: ItemIcon }) => (
          <DropdownMenuItem
            key={id}
            onSelect={() => onTabChange(id)}
            aria-current={activeTab === id ? "page" : undefined}
            className={`gap-2.5 text-[13px] font-medium ${activeTab === id ? "text-blue-700" : "text-slate-700"}`}
          >
            <ItemIcon className="h-4 w-4 shrink-0" />
            <span className="flex-1 truncate">{t(label)}</span>
            {count && <span className="text-[11px] tabular-nums text-slate-400">{count}</span>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
