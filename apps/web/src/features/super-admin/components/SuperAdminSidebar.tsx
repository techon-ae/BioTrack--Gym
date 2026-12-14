import React from "react";
import { ChevronDown, ChevronLeft, KeyRound, LogOut } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@biometric/ui";
import { BrandLogo, BrandMark } from "@/components/BrandMark";
import { useIsNarrowScreen } from "@/lib/useIsNarrowScreen";
import { NAV_SECTIONS, type SuperAdminTab } from "../lib/pages";
import { tr } from "@/i18n";

interface SuperAdminSidebarProps {
  activeTab: SuperAdminTab;
  onTabChange: (tab: SuperAdminTab) => void;
  /** Small numbers beside a menu item. */
  counts: Partial<Record<SuperAdminTab, number>>;
  admin: { name?: string; email?: string } | null;
  onLogout: () => void;
  onChangePassword: () => void;
}

/** The console menu, drawn like the client app's: on the grey page, with the chosen item as a white pill. */
export const SuperAdminSidebar: React.FC<SuperAdminSidebarProps> = ({ activeTab, onTabChange, counts, admin, onLogout, onChangePassword }) => {
  const [collapsedByUser, setCollapsed] = React.useState(false);
  const collapsed = useIsNarrowScreen() || collapsedByUser;
  const initials = (admin?.name || "SA").substring(0, 2).toUpperCase();

  return (
    <aside className={`${collapsed ? "w-[72px]" : "w-60"} flex h-full shrink-0 select-none flex-col overflow-hidden transition-[width] duration-200`}>
      <div className={`flex h-[72px] shrink-0 items-center ${collapsed ? "justify-center" : "justify-between px-4"}`}>
        {collapsed ? (
          <button type="button" onClick={() => setCollapsed(false)} aria-label={tr("Open the menu")} className="rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
            <BrandMark className="h-12 w-12" />
          </button>
        ) : (
          <>
            <BrandLogo className="h-12 w-auto" />
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label={tr("Close the menu")}
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-2 hover:bg-row-hover hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-2">
        {NAV_SECTIONS.map((section) => (
          <div key={section.title} className="space-y-1">
            {!collapsed && <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-ink-3">{tr(section.title)}</p>}
            {section.items.map(({ id, label, icon: Icon }) => {
              const active = id === activeTab;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onTabChange(id)}
                  title={collapsed ? tr(label) : undefined}
                  aria-current={active ? "page" : undefined}
                  className={`flex w-full items-center gap-2.5 rounded-full py-2 text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
                    collapsed ? "justify-center px-0" : "px-3"
                  } ${active ? "border border-white bg-white text-ink shadow-card" : "border border-transparent text-ink-2 hover:bg-row-hover hover:text-ink"}`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? "text-primary" : ""}`} />
                  {!collapsed && <span className="min-w-0 flex-1 truncate text-start">{tr(label)}</span>}
                  {!collapsed && counts[id] !== undefined && (
                    <span className="rounded-full bg-primary-soft px-2 text-[11px] font-semibold text-primary">{counts[id]}</span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="shrink-0 p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={`flex w-full items-center gap-2.5 rounded-lg p-1.5 text-start transition-colors hover:bg-row-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${collapsed ? "justify-center" : ""}`}
              title={admin?.name}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">{initials}</span>
              {!collapsed && (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium leading-tight text-ink">{admin?.name || tr("Super Admin")}</span>
                    <span className="block truncate text-[11px] leading-tight text-ink-3">{tr("Super Admin")}</span>
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-ink-3" />
                </>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top" className="w-56 p-1.5">
            <div className="px-2 py-2">
              <p className="text-sm font-semibold text-ink">{admin?.name}</p>
              {admin?.email && <p className="truncate text-xs text-ink-2">{admin.email}</p>}
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onChangePassword} className="cursor-pointer font-medium">
              <KeyRound className="me-2 h-4 w-4" />
              {tr("Change password")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onLogout} className="cursor-pointer font-medium text-bad">
              <LogOut className="me-2 h-4 w-4" />
              {tr("Sign out")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );
};
