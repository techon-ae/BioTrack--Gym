import type { CanFn } from "@/features/auth/lib/permissions";

/** What every gym setup page gets from the dashboard. */
export interface SetupViewProps {
  can: CanFn;
  /** Branches for the branch pickers. */
  branches: { id: string; name: string }[];
}
