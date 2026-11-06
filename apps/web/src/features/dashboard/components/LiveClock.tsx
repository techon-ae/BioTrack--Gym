import React, { useEffect, useState } from "react";

const TIME_FORMAT: Intl.DateTimeFormatOptions = {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
};

const DATE_FORMAT: Intl.DateTimeFormatOptions = {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
};

/**
 * Self-updating clock. It owns its own 1-second timer so only this tiny
 * component re-renders each tick, instead of the whole dashboard page.
 */
export const LiveClock: React.FC = () => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="hidden xl:block text-right">
      <span className="text-xs font-semibold text-slate-800 block">
        {now.toLocaleTimeString("en-US", TIME_FORMAT)}
      </span>
      <span className="text-[11px] text-slate-400 block font-medium">
        {now.toLocaleDateString("en-US", DATE_FORMAT)}
      </span>
    </div>
  );
};
