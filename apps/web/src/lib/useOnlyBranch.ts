import { useEffect } from "react";

/**
 * Picks the branch for the person when a form opens and there is exactly one active branch to choose from,
 * so they do not have to open a dropdown that has a single entry. Does nothing once a branch is chosen.
 */
export function useOnlyBranch(
  open: boolean,
  branches: readonly { id: string; isActive: boolean }[],
  chosen: string,
  choose: (branchId: string) => void,
) {
  const active = branches.filter((b) => b.isActive);
  const only = active.length === 1 ? active[0].id : null;
  useEffect(() => {
    if (open && only && !chosen) choose(only);
    // choose is a fresh closure on every render; only the open state, the single branch and the choice matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, only, chosen]);
}
