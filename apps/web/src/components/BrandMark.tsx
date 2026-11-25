import React from "react";

// The files come from the BioTrack logo kit (public/brand). `dark` picks the version made for dark backgrounds.

/** The BioTrack symbol alone, for small places: a fingerprint inside a ring. */
export const BrandMark: React.FC<{ className?: string; dark?: boolean }> = ({ className = "h-9 w-9", dark = false }) => (
  <img
    src={dark ? "/brand/biotrack-symbol-on-dark.svg" : "/brand/biotrack-symbol-small-color.svg"}
    alt="BioTrack"
    className={className}
    draggable={false}
  />
);

/** The symbol with the BioTrack name beside it. Set the height; the width follows. */
export const BrandLogo: React.FC<{ className?: string; dark?: boolean }> = ({ className = "h-10 w-auto", dark = false }) => (
  <img
    src={dark ? "/brand/biotrack-horizontal-on-dark.svg" : "/brand/biotrack-horizontal-color.svg"}
    alt="BioTrack"
    width={1526}
    height={436}
    className={className}
    draggable={false}
  />
);
