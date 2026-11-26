import React, { useState } from "react";
import { Bell } from "@biometric/ui";
import type { CanFn } from "../../auth/lib/permissions";
import { NotificationsPanel } from "./NotificationsPanel";

interface NotificationsButtonProps {
  /** Requests waiting for this person, shown on the bell. */
  count: number;
  can: CanFn;
  onOpenPage: (page: string) => void;
}

/** The header's bell: how many requests are waiting, and the side panel that lists them. */
export const NotificationsButton: React.FC<NotificationsButtonProps> = ({ count, can, onOpenPage }) => {
  const [open, setOpen] = useState(false);
  const label = count > 0 ? `Notifications: ${count} waiting` : "Notifications";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        title={label}
        className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white text-ink shadow-card transition-all hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
      >
        <Bell className="h-[18px] w-[18px]" />
        {count > 0 && (
          <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>
      <NotificationsPanel open={open} onOpenChange={setOpen} can={can} onOpenPage={onOpenPage} />
    </>
  );
};
