import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Card } from "@biometric/ui";
import { BrandLogo } from "@/components/BrandMark";

/** The frame of the signed-out password pages: logo, one card and a way back to sign in. */
export const AuthCard: React.FC<{ title: string; description: string; children: React.ReactNode }> = ({
  title,
  description,
  children,
}) => (
  <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-[#e6e9ee] via-[#dfe3e8] to-[#d3d8e0] px-4 py-12 font-sans">
    <BrandLogo className="mb-6 h-20 w-auto" />
    <div className="w-full max-w-md">
      <Card className="rounded-[32px] border-white p-8 shadow-float">
        <div className="mb-5 border-b border-line pb-3">
          <h1 className="text-base font-semibold text-ink">{title}</h1>
          <p className="mt-0.5 text-xs text-ink-2">{description}</p>
        </div>
        {children}
      </Card>
      <p className="mt-6 text-center">
        <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to sign in
        </Link>
      </p>
    </div>
  </div>
);
