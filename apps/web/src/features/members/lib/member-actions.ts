import { ArrowRightLeft, Fingerprint, Pencil, RefreshCw, Trash2, UserX } from "lucide-react";
import type { RowMenuItem } from "@biometric/ui";
import type { MemberRecord } from "@biometric/shared";
import { tr } from "@/i18n";

export interface MemberActionHandlers {
  onOpenEdit: (emp: MemberRecord) => void;
  /** Asks to delete someone who never worked (the server refuses anyone with history). */
  onRequestDelete: (emp: MemberRecord) => void;
  onOpenTransfer: (emp: MemberRecord) => void;
  onOpenTerminate: (emp: MemberRecord) => void;
  onReactivate: (emp: MemberRecord) => void;
  onOpenBio?: (emp: MemberRecord) => void;
}

export const EDIT_MEMBER_LABEL = "Edit details";

/** What can be done to one member, for the table row and for the side view. */
export function memberActions(
  emp: MemberRecord,
  handlers: MemberActionHandlers,
  canUpdate: boolean,
  canDelete: boolean
): RowMenuItem[] {
  const items: RowMenuItem[] = [];
  if (canUpdate) {
    items.push(
      { label: tr(EDIT_MEMBER_LABEL), icon: Pencil, onSelect: () => handlers.onOpenEdit(emp) },
      { label: tr("Transfer"), icon: ArrowRightLeft, onSelect: () => handlers.onOpenTransfer(emp) },
      emp.status !== "TERMINATED"
        ? { label: tr("End employment"), icon: UserX, tone: "danger", separated: true, onSelect: () => handlers.onOpenTerminate(emp) }
        : { label: tr("Reactivate"), icon: RefreshCw, separated: true, onSelect: () => handlers.onReactivate(emp) }
    );
  }
  if (handlers.onOpenBio) {
    items.push({ label: tr("Biometrics"), icon: Fingerprint, separated: canUpdate || canDelete, onSelect: () => handlers.onOpenBio?.(emp) });
  }
  if (canDelete) {
    items.push({ label: tr("Delete member"), icon: Trash2, tone: "danger", separated: !handlers.onOpenBio, onSelect: () => handlers.onRequestDelete(emp) });
  }
  return items;
}
