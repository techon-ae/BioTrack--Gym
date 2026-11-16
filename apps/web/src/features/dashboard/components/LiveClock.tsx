import React, { useEffect, useState } from "react";
import { formatInstantTime } from "@biometric/ui";

const DATE_FORMAT: Intl.DateTimeFormatOptions = {
  weekday: "short",
  month: "short",
  day: "numeric",
};

/**
 * Self-updating clock. It owns its own timer so only this tiny
 * component re-renders each tick, instead of the whole dashboard page.
 */
export const LiveClock: React.FC = () => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="flex items-baseline gap-2 text-ink-2">
      <span className="text-[13px] font-medium text-ink tabular-nums">{formatInstantTime(now)}</span>
      <span className="text-xs">{now.toLocaleDateString("en-US", DATE_FORMAT)}</span>
    </div>
  );
};
