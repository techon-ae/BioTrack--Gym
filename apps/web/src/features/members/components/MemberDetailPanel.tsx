import React from "react";
import { ArrowLeft, Pencil, X } from "lucide-react";
import { Avatar, Button, Card, RowMenu, Skeleton, StatusBadge } from "@biometric/ui";
import type { MemberRecord } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { useMemberDetail } from "../hooks/useMemberDetail";
import { EDIT_MEMBER_LABEL, memberActions, type MemberActionHandlers } from "../lib/member-actions";
import { MEMBER_STATUS_LABEL, memberName, memberPhotoUrl } from "../lib/member-display";
import { MemberDetails } from "./MemberDetails";
import { MemberMemberships } from "./MemberMemberships";
import { tr } from "@/i18n";

interface MemberDetailPanelProps {
  memberId: string;
  /** The same member from the list page, when they are on it. */
  listed?: MemberRecord;
  onClose: () => void;
  actions: MemberActionHandlers;
  canUpdate: boolean;
  canDelete: boolean;
}

/** The open member: who they are and what can be done. */
export const MemberDetailPanel: React.FC<MemberDetailPanelProps> = (props) => {
  const { memberId, listed, onClose, actions, canUpdate, canDelete } = props;
  const { member, error } = useMemberDetail(memberId, listed, onClose);

  if (!member) {
    return error ? (
      <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        {errorMessage(error, tr("Could not load this member. Check your connection and try again."))}
      </p>
    ) : (
      <Skeleton className="h-24 w-full rounded-3xl" />
    );
  }
  const name = memberName(member);
  const photo = memberPhotoUrl(member);
  // Editing has its own button, so the menu holds the rest.
  const menu = memberActions(member, actions, canUpdate, canDelete).filter((item) => item.label !== tr(EDIT_MEMBER_LABEL));

  return (
    <div className="min-w-0 space-y-4">
      <Button variant="ghost" size="sm" className="-ms-2 gap-1.5" onClick={onClose}>
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
        {tr("Back to members")}
      </Button>
      <Card className="flex flex-wrap items-center gap-4 border border-slate-200 bg-white p-4">
        {photo ? (
          <img src={photo} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" />
        ) : (
          <Avatar name={name} size="lg" className="h-14 w-14" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold text-ink">{name}</h2>
            <StatusBadge status={member.status} label={tr(MEMBER_STATUS_LABEL[member.status])} />
          </div>
          <p className="truncate text-sm text-ink-2">
            {[`ID ${member.memberCode}`, member.branchName]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canUpdate && (
            <Button variant="outline" size="sm" onClick={() => actions.onOpenEdit(member)} className="gap-1.5">
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              {tr("Edit")}
            </Button>
          )}
          <RowMenu items={menu} label={tr("Actions for {name}", { name })} />
          <Button variant="ghost" size="sm" onClick={onClose} aria-label={tr("Close and show the full table")} title={tr("Back to the table")}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </Card>

      <Card className="border border-slate-200 bg-white p-5">
        <MemberMemberships memberId={member.id} memberLabel={`${name} (${member.memberCode})`} />
      </Card>

      <MemberDetails member={member} />
    </div>
  );
};
