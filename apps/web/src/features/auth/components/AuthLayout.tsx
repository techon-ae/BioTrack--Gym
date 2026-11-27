import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/BrandMark";
import { LoginShowcase } from "./LoginShowcase";

/** The main button of the signed-out pages. */
export const AUTH_BUTTON = "h-12 w-full bg-gradient-to-b from-[#5b8cff] to-primary text-sm font-semibold shadow-glow";

/** The heading and one line of help above a signed-out form. */
export const AuthHeading: React.FC<{ title: string; description: string }> = ({ title, description }) => (
  <div className="mb-6 text-center">
    <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
    <p className="mt-1.5 text-sm text-slate-600">{description}</p>
  </div>
);

/** The frame of every signed-out page: the form on the left, the product picture on the right (wide screens). */
export const AuthLayout: React.FC<{ children: React.ReactNode; backToSignIn?: boolean }> = ({ children, backToSignIn = false }) => (
  // One flat colour: the cut corner of the picture is painted in it, so they must match.
  <main className="flex h-dvh overflow-hidden bg-[#edf0f8] font-sans">
    <section className="flex min-w-0 flex-1 flex-col overflow-y-auto px-4 py-6 sm:px-8 lg:max-w-[44%] lg:px-12 lg:py-8">
      {/* my-auto centres the form, and still lets it scroll on a short screen. */}
      <div className="mx-auto my-auto w-full max-w-sm py-4 pb-[10vh] [@media(max-height:760px)]:pb-4">
        <BrandLogo className="mx-auto mb-16 h-20 w-auto [@media(max-height:760px)]:mb-8 [@media(max-height:760px)]:h-14" />
        {children}
        {backToSignIn && (
          <p className="mt-6 text-center">
            <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to sign in
            </Link>
          </p>
        )}
      </div>

      <p className="text-xs text-slate-600">&copy; {new Date().getFullYear()} BioTrack. All rights reserved.</p>
    </section>

    <LoginShowcase />
  </main>
);
