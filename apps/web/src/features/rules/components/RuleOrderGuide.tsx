import React from "react";
import { Building2, ChevronRight, Globe, Network, UserRound, UsersRound, cn } from "@biometric/ui";
import type { BranchFocus } from "./RulesView";

const STEPS = [
  { icon: UserRound, title: "Personal rules", text: "Used if the person has rules of their own." },
  { icon: UsersRound, title: "Group rules", text: "If not, used if they are in a group that has its own rules." },
  { icon: Network, title: "Department rules", text: "If not, used if their department has its own rules." },
  { icon: Globe, title: "Global rules", text: "If none of these, the company rules that everyone else follows." },
];

/** Explains, in order, which rule set a person follows, plus what the branch picker changes. */
export const RuleOrderGuide: React.FC<{ branch: BranchFocus }> = ({ branch }) => (
  <section aria-labelledby="rule-order-title" className="max-w-4xl rounded-2xl border border-slate-200 bg-white p-5">
    <h2 id="rule-order-title" className="text-sm font-semibold text-slate-900">
      Which rules does each person follow?
    </h2>
    <p className="mt-0.5 text-[13px] text-slate-500">The system checks in this order and stops at the first match.</p>

    <ol className="mt-4 grid gap-2 sm:grid-cols-2 sm:gap-y-2 xl:grid-cols-4 xl:gap-y-0">
      {STEPS.map(({ icon: Icon, title, text }, i) => (
        <li key={title} className="flex min-w-0 items-stretch">
          <div className="flex min-w-0 flex-1 items-start gap-3 rounded-xl bg-slate-50 p-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-blue-600 ring-1 ring-slate-200">
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">
                <span className="mr-1 text-slate-400">{i + 1}.</span>
                {title}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{text}</p>
            </div>
          </div>
          <ChevronRight
            aria-hidden="true"
            className={cn(
              "mx-1 hidden h-4 w-4 shrink-0 self-center text-slate-300 sm:block",
              i % 2 === 1 && "sm:hidden xl:block",
              i === STEPS.length - 1 && "xl:hidden"
            )}
          />
        </li>
      ))}
    </ol>

    <p className="mt-4 text-[13px] leading-relaxed text-slate-600">
      Only one set applies to a person, never a mix. Holidays also come only from that set, so a personal, group or
      department rule set needs its own holidays.
    </p>

    <p className="mt-3 flex items-start gap-2 border-t border-slate-100 pt-3 text-[13px] text-slate-600">
      <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
      {branch ? (
        <span>
          You are viewing <span className="font-medium text-slate-900">{branch.name}</span>. Global rules are shared
          by every branch. To give {branch.name} different rules, create a department rule set for its departments.
        </span>
      ) : (
        <span>You are viewing all branches. Pick a branch at the top to see only its departments.</span>
      )}
    </p>
  </section>
);
