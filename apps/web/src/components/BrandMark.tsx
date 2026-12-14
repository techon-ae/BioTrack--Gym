import React from "react";
import { tr } from "@/i18n";

// The files come from the BioTrack logo kit (public/brand). `dark` picks the version made for dark backgrounds.

/** The BioTrack symbol alone: a detailed fingerprint inside a ring, in the bright purple-to-cyan colours (light and dark pages). */
export const BrandMark: React.FC<{ className?: string }> = ({ className = "h-9 w-9" }) => (
  <img
    src="/brand/biotrack-symbol-on-dark.svg"
    alt={tr("BioTrack Gym")}
    className={className}
    draggable={false}
  />
);

/** The symbol with the BioTrack name beside it. Set the height; the width follows. */
export const BrandLogo: React.FC<{ className?: string; dark?: boolean }> = ({ className = "h-10 w-auto", dark = false }) => (
  <img
    src={dark ? "/brand/biotrack-horizontal-on-dark.svg" : "/brand/biotrack-horizontal-color.svg"}
    alt={tr("BioTrack Gym")}
    width={1526}
    height={436}
    className={className}
    draggable={false}
  />
);
