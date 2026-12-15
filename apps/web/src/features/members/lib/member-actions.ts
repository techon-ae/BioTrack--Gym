import { ArrowRightLeft, Fingerprint, Info, LogIn, MessageCircle, MessageCircleOff, Pencil, RefreshCw, Send, Trash2, UserX } from "lucide-react";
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
  /** Opens the member beside the list: details, memberships and payments. */
  onOpenDetails?: (emp: MemberRecord) => void;
  /** Adds a check-in the terminal did not record. */
  onManualEntrance?: (emp: MemberRecord) => void;
  /** Writes the members to the terminals now instead of waiting for the next sync. */
  onSyncDevices?: () => void;
  /** Turns the automatic WhatsApp messages on or off for this member. */
  onToggleWhatsapp?: (emp: MemberRecord, optIn: boolean) => void;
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
  if (handlers.onOpenDetails) {
    items.push({ label: tr("Details, memberships and payments"), icon: Info, onSelect: () => handlers.onOpenDetails?.(emp) });
  }
  if (handlers.onManualEntrance) {
    items.push({ label: tr("Manual entrance"), icon: LogIn, onSelect: () => handlers.onManualEntrance?.(emp) });
  }
  if (canUpdate) {
    items.push(
      { label: tr(EDIT_MEMBER_LABEL), icon: Pencil, separated: items.length > 0, onSelect: () => handlers.onOpenEdit(emp) },
      { label: tr("Transfer"), icon: ArrowRightLeft, onSelect: () => handlers.onOpenTransfer(emp) },
      emp.status !== "TERMINATED"
        ? { label: tr("End employment"), icon: UserX, tone: "danger", separated: true, onSelect: () => handlers.onOpenTerminate(emp) }
        : { label: tr("Reactivate"), icon: RefreshCw, separated: true, onSelect: () => handlers.onReactivate(emp) }
    );
  }
  if (handlers.onOpenBio) {
    items.push({ label: tr("Biometrics"), icon: Fingerprint, separated: canUpdate || canDelete, onSelect: () => handlers.onOpenBio?.(emp) });
  }
  if (handlers.onToggleWhatsapp && canUpdate) {
    const on = emp.whatsappOptIn !== false;
    items.push({
      label: on ? tr("Stop WhatsApp messages") : tr("Allow WhatsApp messages"),
      icon: on ? MessageCircleOff : MessageCircle,
      onSelect: () => handlers.onToggleWhatsapp?.(emp, !on),
    });
  }
  if (handlers.onSyncDevices) {
    items.push({ label: tr("Send members to devices"), icon: Send, onSelect: () => handlers.onSyncDevices?.() });
  }
  if (canDelete) {
    items.push({ label: tr("Delete member"), icon: Trash2, tone: "danger", separated: !handlers.onOpenBio, onSelect: () => handlers.onRequestDelete(emp) });
  }
  return items;
}
