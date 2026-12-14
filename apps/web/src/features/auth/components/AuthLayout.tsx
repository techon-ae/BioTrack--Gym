import React from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/BrandMark";
import { LoginShowcase } from "./LoginShowcase";
import { useT } from "@/i18n";
import { LanguageSwitch } from "@/i18n/LanguageSwitch";
import { tr } from "@/i18n";

/** The main button of the signed-out pages. */
export const AUTH_BUTTON = "h-12 w-full bg-gradient-to-b from-[#5b8cff] to-primary text-sm font-semibold shadow-glow";

/** The heading and one line of help above a signed-out form. */
export const AuthHeading: React.FC<{ title: string; description: string }> = ({ title, description }) => (
  <div className="mb-6 text-center">
    <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
    <p className="mt-1.5 text-sm text-slate-600">{description}</p>
  </div>
);

/**
 * A sign-in failure. It takes no room of its own and sits in the space above what follows it, so
 * nothing moves when it appears or goes.
 */
export const AuthError: React.FC<{ message?: string | null }> = ({ message }) => (
  <div className="relative">
    {message && (
      <div className="absolute inset-x-0 bottom-0 pb-3">
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
          <span>{message}</span>
        </div>
      </div>
    )}
  </div>
);

/** The frame of every signed-out page: the form on the left, the product picture on the right (wide screens). */
export const AuthLayout: React.FC<{ children: React.ReactNode; backToSignIn?: boolean }> = ({ children, backToSignIn = false }) => {
  const t = useT();
  return (
  // One flat colour: the cut corner of the picture is painted in it, so they must match.
  <main className="flex h-dvh overflow-hidden bg-[#edf0f8] font-sans">
    <section className="flex min-w-0 flex-1 flex-col overflow-y-auto px-4 py-6 sm:px-8 lg:max-w-[44%] lg:px-12 lg:py-8">
      {/* Held from the top, not centred: a message under a box then moves only what is below it.
          The room under the logo is where AuthError shows. */}
      <div className="mx-auto mb-auto w-full max-w-sm pb-4 pt-[16vh] [@media(max-height:760px)]:pt-[8vh]">
        <BrandLogo className="mx-auto mb-[5.5rem] h-20 w-auto [@media(max-height:760px)]:h-14" />
        {children}
        {backToSignIn && (
          <p className="mt-6 text-center">
            <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Back to sign in")}
            </Link>
          </p>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-slate-600">{tr("© {v} BioTrack Gym. {v2}", { v: new Date().getFullYear(), v2: t("All rights reserved.") })}</p>
        <LanguageSwitch />
      </div>
    </section>

    <LoginShowcase />
  </main>
  );
};
