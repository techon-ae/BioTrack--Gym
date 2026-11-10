import React from "react";
import { ArrowRight, Building2, Search, Shield, ShieldCheck, Sliders, UserCheck, Users } from "lucide-react";
import { cn, EmptyState, Input, StatCard } from "@biometric/ui";

interface OverviewCard {
  id: string;
  title: string;
  description: string;
  /** A live fact, e.g. "6 accounts, 5 active". */
  detail?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
  onOpen: () => void;
}

interface OverviewGroup {
  title: string;
  hint: string;
  cards: OverviewCard[];
}

interface SettingsOverviewProps {
  canSeeUsers: boolean;
  canSeeRoles: boolean;
  canSeeAudit: boolean;
  canSeeRules: boolean;
  /** Branches read right: the Workspace card and the branch count. */
  canSeeWorkspace: boolean;
  accounts: { total: number; active: number };
  roleCount: number;
  customRoleCount: number;
  branchCount: number | null;
  onOpenTab: (tab: "users" | "permissions" | "audit" | "profile") => void;
  onOpenPage: (tab: string) => void;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The Settings start page: live numbers on top, then every setting grouped by what you want to do. */
export const SettingsOverview: React.FC<SettingsOverviewProps> = ({
  canSeeUsers,
  canSeeRoles,
  canSeeAudit,
  canSeeRules,
  canSeeWorkspace,
  accounts,
  roleCount,
  customRoleCount,
  branchCount,
  onOpenTab,
  onOpenPage,
}) => {
  const [query, setQuery] = React.useState("");

  const groups: OverviewGroup[] = [
    {
      title: "People and access",
      hint: "Who can sign in, what they can do, and what they have done.",
      cards: [
        canSeeUsers && {
          id: "users",
          title: "Accounts",
          description: "Create logins and choose whose data each person can see.",
          detail: `${plural(accounts.total, "account")}, ${accounts.active} active`,
          icon: Users,
          tone: "bg-emerald-50 text-emerald-600 border-emerald-100",
          onOpen: () => onOpenTab("users"),
        },
        canSeeRoles && {
          id: "permissions",
          title: "Roles and permissions",
          description: "Decide what each role can do in every module. Add your own roles.",
          detail:
            customRoleCount > 0
              ? `${roleCount} built-in, ${customRoleCount} of your own`
              : `${roleCount} built-in roles`,
          icon: Shield,
          tone: "bg-purple-50 text-purple-600 border-purple-100",
          onOpen: () => onOpenTab("permissions"),
        },
        canSeeAudit && {
          id: "audit",
          title: "Activity log",
          description: "See who signed in, changed a role, or approved a request, and when.",
          icon: ShieldCheck,
          tone: "bg-indigo-50 text-indigo-600 border-indigo-100",
          onOpen: () => onOpenTab("audit"),
        },
      ].filter(Boolean) as OverviewCard[],
    },
    {
      title: "Attendance",
      hint: "How a working day is judged.",
      cards: [
        canSeeRules && {
          id: "rules",
          title: "Rules and holidays",
          description: "Holidays, weekends, overtime, late and early rules, and alert limits.",
          icon: Sliders,
          tone: "bg-amber-50 text-amber-600 border-amber-100",
          onOpen: () => onOpenPage("rules"),
        },
      ].filter(Boolean) as OverviewCard[],
    },
    {
      title: "Company",
      hint: "Your workspace at a glance.",
      cards: [
        canSeeWorkspace && {
          id: "profile",
          title: "Workspace",
          description: "Your branches, their time zones and how many people work in each.",
          detail: branchCount === null ? undefined : plural(branchCount, "branch", "branches"),
          icon: Building2,
          tone: "bg-blue-50 text-blue-600 border-blue-100",
          onOpen: () => onOpenTab("profile"),
        },
      ].filter(Boolean) as OverviewCard[],
    },
  ];

  const needle = query.trim().toLowerCase();
  const visibleGroups = groups
    .map((g) => ({
      ...g,
      cards: g.cards.filter(
        (c) => !needle || `${c.title} ${c.description} ${c.detail ?? ""}`.toLowerCase().includes(needle),
      ),
    }))
    .filter((g) => g.cards.length > 0);

  const totalCards = groups.reduce((n, g) => n + g.cards.length, 0);
  const hasStats = canSeeUsers || canSeeRoles || canSeeWorkspace;

  return (
    <div className="space-y-8">
      {hasStats && (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {canSeeUsers && (
          <>
            <StatCard
              label="Accounts"
              value={accounts.total}
              hint="People who can sign in"
              icon={Users}
              tone="bg-emerald-50 text-emerald-600"
            />
            <StatCard
              label="Active now"
              value={accounts.active}
              hint={
                accounts.total - accounts.active > 0
                  ? `${accounts.total - accounts.active} switched off`
                  : "Everyone is active"
              }
              icon={UserCheck}
              tone="bg-teal-50 text-teal-600"
            />
          </>
        )}
        {canSeeRoles && (
          <StatCard
            label="Roles"
            value={roleCount + customRoleCount}
            hint={customRoleCount > 0 ? `${customRoleCount} created by you` : "All built-in"}
            icon={Shield}
            tone="bg-purple-50 text-purple-600"
          />
        )}
        {canSeeWorkspace && (
          <StatCard
            label="Branches"
            value={branchCount ?? "-"}
            hint="Locations in your company"
            icon={Building2}
            tone="bg-blue-50 text-blue-600"
          />
        )}
      </div>
      )}

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Find a setting (${totalCards} available)`}
          aria-label="Find a setting"
          className="pl-9"
        />
      </div>

      {visibleGroups.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No setting matches your search"
          description="Try a shorter word, such as roles, holidays or branch."
        />
      ) : (
        visibleGroups.map((group) => (
          <section key={group.title} aria-labelledby={`settings-${group.title}`}>
            <div className="mb-3">
              <h2 id={`settings-${group.title}`} className="text-base font-semibold text-slate-900">
                {group.title}
              </h2>
              <p className="text-sm text-slate-500">{group.hint}</p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {group.cards.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={card.onOpen}
                    className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                  >
                    <span className={cn("flex h-11 w-11 items-center justify-center rounded-xl border", card.tone)}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="mt-4 text-base font-semibold text-slate-900">{card.title}</span>
                    <span className="mt-1 flex-1 text-sm leading-relaxed text-slate-500">{card.description}</span>
                    <span className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <span className="truncate text-xs font-medium text-slate-600">{card.detail ?? "Open to view"}</span>
                      <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-blue-600">
                        Open
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
};
