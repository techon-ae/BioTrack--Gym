import React from "react";
import { BrandMark } from "@/components/BrandMark";
import { useT } from "@/i18n";

// The picture has a bite taken out of its top right corner, holding the round mark. These three sizes
// build that shape: the bite itself, and the two small curves where it meets the picture's edges.
const PAGE = "#edf0f8";
const CURVE = 28;
const BITE = 80;
const CORNER = `radial-gradient(circle at bottom left, transparent ${CURVE - 0.5}px, ${PAGE} ${CURVE}px)`;

/** The picture half of the sign-in page: a terminal reading a face, with the product line under it. */
export const LoginShowcase: React.FC = () => {
  const t = useT();
  return (
  <div className="hidden min-w-0 flex-1 py-4 pe-4 lg:flex">
    {/* Square top right corner: the bite covers it, and a rounded one would leave a hairline. */}
    <div className="relative flex-1 overflow-hidden rounded-[32px] rounded-tr-none bg-[#9fb7e8]">
      <img src="/brand/login-device.jpg" alt="" className="absolute inset-0 h-full w-full object-cover object-[38%_top]" />
      {/* The brand blue rises from the bottom right, so the text reads and the terminal stays clear. */}
      <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(120%_85%_at_100%_100%,rgb(24_60_196/0.96)_0%,rgb(24_60_196/0.75)_30%,transparent_62%)]" />

      <div aria-hidden="true">
        <div
          className="absolute right-0 top-0 flex items-start justify-end"
          style={{ width: BITE, height: BITE, background: PAGE, borderBottomLeftRadius: CURVE }}
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-card">
            <BrandMark className="h-10 w-10" />
          </span>
        </div>
        <div className="absolute top-0" style={{ right: BITE, width: CURVE, height: CURVE, background: CORNER }} />
        <div className="absolute right-0" style={{ top: BITE, width: CURVE, height: CURVE, background: CORNER }} />
      </div>

      {/* Sizes keep the words to the right of the terminal on a laptop screen. */}
      <div className="absolute bottom-8 right-8 max-w-[18rem] text-white xl:max-w-[21rem] 2xl:bottom-12 2xl:right-12 2xl:max-w-[28rem]">
        <span aria-hidden="true" className="mb-4 block h-1 w-14 rounded-full bg-gradient-to-r from-[#22d3ee] to-white" />
        <p className="text-2xl font-semibold leading-[1.2] tracking-tight xl:text-[1.75rem] 2xl:text-4xl">
          {t("Gym management")}
        </p>
        <p className="mt-3 text-sm leading-relaxed text-white/80 2xl:text-base">
          {t("Members, memberships and check-ins for every branch.")}
        </p>
      </div>
    </div>
  </div>
  );
};
