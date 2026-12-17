import React from "react";
import { tr } from "@/i18n";

// The files come from the TecGym logo kit (public/brand). `dark` picks the version made for dark backgrounds.

/** The symbol alone, in the bright purple-to-cyan colours (works on light and dark pages). */
export const BrandMark: React.FC<{ className?: string }> = ({ className = "h-9 w-9" }) => (
  <img
    src="/brand/tecgym-symbol-color-512.png"
    alt={tr("BioTrack Gym")}
    className={className}
    draggable={false}
  />
);

/** The symbol with the name beside it. Set the height; the width follows. */
export const BrandLogo: React.FC<{ className?: string; dark?: boolean }> = ({ className = "h-10 w-auto", dark = false }) => (
  <img
    src={dark ? "/brand/tecgym-horizontal-on-dark-1200.png" : "/brand/tecgym-horizontal-color-1200.png"}
    alt={tr("BioTrack Gym")}
    width={1200}
    height={372}
    className={className}
    draggable={false}
  />
);
