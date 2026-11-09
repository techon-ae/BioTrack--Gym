import React from "react";
import { ChevronDown } from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@biometric/ui";
import type { NavSection } from "./DashboardSidebar";

interface SidebarNavGroupProps {
  section: NavSection;
  activeTab: string;
  isOpen: boolean;
  isSidebarCollapsed: boolean;
  onOpenChange: (open: boolean) => void;
  onTabChange: (tab: string) => void;
}

/**
 * One sidebar section: an expanding list normally,
 * a flyout menu when the sidebar is collapsed to icons.
 */
export const SidebarNavGroup: React.FC<SidebarNavGroupProps> = ({
  section,
  activeTab,
  isOpen,
  isSidebarCollapsed,
  onOpenChange,
  onTabChange,
}) => {
  const { category, icon: SectionIcon, items } = section;
  const hasActiveItem = items.some((item) => item.id === activeTab);

  if (isSidebarCollapsed) {
    return (
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          title={category}
          aria-label={category}
          className={`flex w-full items-center justify-center rounded-lg py-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
            hasActiveItem ? "bg-blue-50 text-blue-600" : "text-slate-400 hover:bg-slate-50 hover:text-slate-600"
          }`}
        >
          <SectionIcon className="h-[18px] w-[18px]" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" align="start" sideOffset={10} collisionPadding={12} className="w-56">
          <DropdownMenuLabel>{category}</DropdownMenuLabel>
          {items.map(({ id, label, count, icon: ItemIcon }) => (
            <DropdownMenuItem
              key={id}
              onSelect={() => onTabChange(id)}
              aria-current={activeTab === id ? "page" : undefined}
              className={`gap-2.5 text-[13px] font-medium ${activeTab === id ? "text-blue-700" : "text-slate-700"}`}
            >
              <ItemIcon className="h-4 w-4 shrink-0" />
              <span className="flex-1 truncate">{label}</span>
              {count && <span className="text-[11px] tabular-nums text-slate-400">{count}</span>}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  const headerTone = hasActiveItem && !isOpen
    ? "bg-blue-50 text-blue-700"
    : isOpen
      ? "text-slate-900 hover:bg-slate-50"
      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900";

  return (
    <Collapsible open={isOpen} onOpenChange={onOpenChange}>
      <CollapsibleTrigger
        className={`group flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${headerTone}`}
      >
        <SectionIcon
          className={`h-[18px] w-[18px] shrink-0 ${
            hasActiveItem ? "text-blue-600" : "text-slate-400 group-hover:text-slate-600"
          }`}
        />
        <span className="flex-1 truncate text-left">{category}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 motion-reduce:transition-none ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-nav-group-close data-[state=open]:animate-nav-group-open motion-reduce:animate-none">
        <ul className="my-0.5 ml-[19px] pl-3.5">
          {items.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <li key={item.id} className="group/item relative pb-0.5 last:pb-0">
                {/* The section's line stops at the last item's dot */}
                <span
                  aria-hidden="true"
                  className="absolute -left-3.5 top-0 bottom-0 w-px bg-slate-200 group-last/item:bottom-1/2"
                />
                <button
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                    isActive ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[17px] top-1/2 h-[7px] w-[7px] -translate-y-1/2 rounded-full border transition-colors ${
                      isActive
                        ? "border-blue-600 bg-blue-600 ring-[3px] ring-blue-100"
                        : "border-slate-300 bg-white group-hover/item:border-slate-500"
                    }`}
                  />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.count && (
                    <span
                      className={`rounded-md px-1.5 text-[11px] font-medium tabular-nums ${
                        isActive ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
};
