import React from "react";
import Svg, { Defs, G, LinearGradient, Path, Stop } from "react-native-svg";
import { colors } from "@/theme";
import { SYMBOL_PATHS, WORDMARK_PATHS } from "./logo-paths";

const STOPS = [
  [0, "#8A5CFF"],
  [0.3, "#6F5BFF"],
  [0.46, "#4B7BFF"],
  [0.6, "#12AFFF"],
  [0.78, "#14D6FF"],
  [1, "#33FAFF"],
] as const;

const Symbol: React.FC<{ transform?: string }> = ({ transform }) => (
  <>
    <Defs>
      <LinearGradient id="brand" gradientUnits="userSpaceOnUse" x1="370" y1="100" x2="1187" y2="850">
        {STOPS.map(([offset, color]) => (
          <Stop key={offset} offset={offset} stopColor={color} />
        ))}
      </LinearGradient>
    </Defs>
    <G transform={transform}>
      {SYMBOL_PATHS.map((d) => (
        <Path key={d} d={d} fill="url(#brand)" />
      ))}
    </G>
  </>
);

/** The symbol with the BioTrack name beside it. */
export const BrandLogo: React.FC<{ height?: number }> = ({ height = 56 }) => (
  <Svg width={(height * 1526) / 436} height={height} viewBox="0 0 1526 436" accessibilityLabel="BioTrack">
    <Symbol transform="translate(-118.152 4.492) scale(0.451)" />
    <G transform="translate(490.43 132.5)">
      {WORDMARK_PATHS.map((letter) => (
        <G key={letter.transform} transform={letter.transform}>
          <Path d={letter.d} fill={colors.brandInk} />
        </G>
      ))}
    </G>
  </Svg>
);

/** The symbol alone. */
export const BrandMark: React.FC<{ size?: number }> = ({ size = 36 }) => (
  // The box of the symbol inside the logo's own coordinates.
  <Svg width={size} height={size} viewBox="330 40 940 940" accessibilityLabel="BioTrack">
    <Symbol />
  </Svg>
);
