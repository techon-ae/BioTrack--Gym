import React from "react";
import { ArrowLeft, ArrowRight, Building2 } from "lucide-react";
import type { CompanyChoice } from "@biometric/shared";
import { useT } from "@/i18n";

/** Shown after the password was accepted, when the same sign-in details belong to several companies. */
export const CompanyPicker: React.FC<{
  companies: CompanyChoice[];
  disabled: boolean;
  onPick: (companyId: string) => void;
  onBack: () => void;
}> = ({ companies, disabled, onPick, onBack }) => {
  const t = useT();
  return (
  <div className="space-y-4">
    <div className="text-center">
      <h2 className="text-lg font-semibold text-ink">{t("Choose your company")}</h2>
      <p className="mt-1 text-sm text-slate-600">{t("You have an account in more than one.")}</p>
    </div>
    <ul className="max-h-72 space-y-2 overflow-y-auto p-1">
      {companies.map((company) => (
        <li key={company.companyId}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onPick(company.companyId)}
            className="group flex w-full items-center gap-3 rounded-full border border-white bg-white p-1.5 pe-4 text-start shadow-card transition-colors hover:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
              <Building2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{company.name}</span>
            <ArrowRight className="h-4 w-4 shrink-0 text-ink-3 group-hover:text-primary" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
    <p className="text-center">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        {t("Use another account")}
      </button>
    </p>
  </div>
  );
};
