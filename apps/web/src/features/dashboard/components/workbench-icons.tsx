import React from "react";

/**
 * The Workbench's own icons, drawn on one 48 x 48 grid: a 2 px outline in the current colour,
 * a light blue body and one deeper blue detail each. Decorative only: the card's title names the step.
 */
export type WorkbenchIcon = React.FC<{ className?: string }>;

const SOFT = "fill-primary-soft";
const PAPER = "fill-white";
// Opaque (mixed with white), so shapes behind it never show through.
const ACCENT = "fill-[color-mix(in_srgb,var(--color-primary)_35%,white)]";

const Frame: React.FC<{ className?: string; children: React.ReactNode }> = ({ className, children }) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
);

export const BranchesIcon: WorkbenchIcon = ({ className }) => (
  <Frame className={className}>
    <rect className={SOFT} x="7" y="9" width="21" height="33" rx="2" />
    <rect className={PAPER} x="28" y="21" width="13" height="21" rx="2" />
    <path d="M13 16h3M20 16h3M13 23h3M20 23h3M13 30h3M20 30h3M33 28h3M33 34h3" />
    <rect className={ACCENT} x="15" y="35" width="6" height="7" rx="1" />
    <path d="M4 42h40" />
  </Frame>
);

export const DepartmentsIcon: WorkbenchIcon = ({ className }) => (
  <Frame className={className}>
    <path d="M24 17v7M10 31v-3a4 4 0 0 1 4-4h20a4 4 0 0 1 4 4v3M24 24v7" />
    <rect className={ACCENT} x="17" y="6" width="14" height="11" rx="3" />
    <rect className={SOFT} x="4" y="31" width="12" height="11" rx="3" />
    <rect className={SOFT} x="18" y="31" width="12" height="11" rx="3" />
    <rect className={SOFT} x="32" y="31" width="12" height="11" rx="3" />
  </Frame>
);

export const EmployeesIcon: WorkbenchIcon = ({ className }) => (
  <Frame className={className}>
    <path className={SOFT} d="M6 41v-2c0-7 5.8-12 13-12s13 5 13 12v2z" />
    <circle className={PAPER} cx="19" cy="15" r="8" />
    <circle className={ACCENT} cx="36" cy="17" r="8" />
    <path d="M36 13.5v7M32.500 17h7" />
  </Frame>
);

export const DevicesIcon: WorkbenchIcon = ({ className }) => (
  <Frame className={className}>
    <rect className={SOFT} x="10" y="4" width="28" height="40" rx="5" />
    <rect className={PAPER} x="15" y="9" width="18" height="9" rx="2" />
    <path className={ACCENT} stroke="none" d="M20 12h8v3h-8z" />
    <path d="M17 33v-2a7 7 0 0 1 14 0v3M21 37c.4-1.8.5-3.6.5-5.500a2.5 2.500 0 0 1 5 0c0 2.4-.2 4.7-.8 7" />
  </Frame>
);

export const BreakIcon: WorkbenchIcon = ({ className }) => (
  <Frame className={className}>
    <path className={SOFT} d="M9 20h25v11a10 10 0 0 1-10 10h-5A10 10 0 0 1 9 31z" />
    <path d="M34 23h2.500a5.500 5.500 0 0 1 0 11H33M7 44h30" />
    <path className="stroke-primary/50" d="M16 6c-2.500 3 2.500 5 0 9M23 6c-2.500 3 2.500 5 0 9M30 6c-2.500 3 2.500 5 0 9" />
  </Frame>
);

export const TimetableIcon: WorkbenchIcon = ({ className }) => (
  <Frame className={className}>
    <circle className={SOFT} cx="24" cy="24" r="19" />
    <circle className={PAPER} cx="24" cy="24" r="13" />
    <path className={ACCENT} stroke="none" d="M24 24V11a13 13 0 0 1 11.26 19.500z" />
    <path d="M24 15v9l6 4M24 5v3M43 24h-3M24 43v-3M5 24h3" />
  </Frame>
);

/** A calendar page, shared by the shift, holiday and attendance icons. */
const CalendarPage: React.FC = () => (
  <>
    <rect className={PAPER} x="6" y="9" width="36" height="33" rx="4" />
    <path className={SOFT} d="M6 13a4 4 0 0 1 4-4h28a4 4 0 0 1 4 4v6H6z" />
    <path d="M15 5v8M33 5v8" />
  </>
);

export const ShiftIcon: WorkbenchIcon = ({ className }) => (
  <Frame className={className}>
    <CalendarPage />
    <rect className={ACCENT} x="12" y="24" width="15" height="5" rx="2.500" />
    <rect className={SOFT} x="21" y="32" width="15" height="5" rx="2.500" />
  </Frame>
);

export const AssignIcon: WorkbenchIcon = ({ className }) => (
  <Frame className={className}>
    <rect className={PAPER} x="5" y="8" width="29" height="28" rx="4" />
    <path className={SOFT} d="M5 12a4 4 0 0 1 4-4h21a4 4 0 0 1 4 4v5H5z" />
    <path d="M12 5v6M27 5v6M11 24h8M11 29h5" />
    <circle className={ACCENT} cx="33" cy="33" r="11" />
    <path d="M28 33.500l3.500 3.500 6.500-7" />
  </Frame>
);

export const RulesIcon: WorkbenchIcon = ({ className }) => (
  <Frame className={className}>
    <rect className={SOFT} x="5" y="6" width="38" height="36" rx="6" />
    <path d="M12 15h24M12 24h24M12 33h24" />
    <circle className={PAPER} cx="19" cy="15" r="4" />
    <circle className={ACCENT} cx="30" cy="24" r="4" />
    <circle className={PAPER} cx="16" cy="33" r="4" />
  </Frame>
);

export const HolidaysIcon: WorkbenchIcon = ({ className }) => (
  <Frame className={className}>
    <CalendarPage />
    <path className={ACCENT} d="M24 22.500l2.5 5 5.500.8-4 3.9.95 5.500L24 35.100l-4.950 2.6.95-5.500-4-3.900 5.500-.8z" />
  </Frame>
);

export const AttendanceIcon: WorkbenchIcon = ({ className }) => (
  <Frame className={className}>
    <rect className={SOFT} x="8" y="8" width="32" height="36" rx="4" />
    <rect className={PAPER} x="13" y="13" width="22" height="26" rx="2" />
    <rect className={ACCENT} x="17" y="4" width="14" height="8" rx="2" />
    <path d="M17 21l2 2 3.500-4M26 21h5M17 31l2 2 3.500-4M26 31h5" />
  </Frame>
);

export const LeaveIcon: WorkbenchIcon = ({ className }) => (
  <Frame className={className}>
    <path className={SOFT} d="M10 7a3 3 0 0 1 3-3h17l9 9v28a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z" />
    <path className={PAPER} d="M30 4v6a3 3 0 0 0 3 3h6" />
    <path d="M16 18h10M16 24h15" />
    <circle className={ACCENT} cx="24" cy="35" r="6" />
    <path d="M21.500 35l2 2 3.500-3.500" />
  </Frame>
);

export const ReportsIcon: WorkbenchIcon = ({ className }) => (
  <Frame className={className}>
    <rect className={PAPER} x="5" y="6" width="38" height="36" rx="4" />
    <rect className={SOFT} x="11" y="25" width="6" height="11" rx="1" />
    <rect className={ACCENT} x="21" y="14" width="6" height="22" rx="1" />
    <rect className={SOFT} x="31" y="20" width="6" height="16" rx="1" />
    <path d="M10 36h28" />
  </Frame>
);
