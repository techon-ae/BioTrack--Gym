import React, { useState } from "react";
import { Combobox, EmptyState } from "@biometric/ui";
import { ScanSearch } from "lucide-react";
import type { CanFn } from "@/features/auth/lib/permissions";
import { membershipsApi } from "@/features/memberships/services/memberships.service";
import { usePagedOptions } from "@/lib/usePagedOptions";
import { tr } from "@/i18n";
import { QuickCheckCard } from "./QuickCheckCard";
import { QuickCheckLists } from "./QuickCheckLists";

interface QuickCheckViewProps {
  can: CanFn;
  /** Opens the member's edit form (on the Members page). */
  onEditMember: (memberId: string) => void;
}

/** Front desk: look a member up (or pick one from a list), see their plan and balance, act in one click. */
export const QuickCheckView: React.FC<QuickCheckViewProps> = ({ can, onEditMember }) => {
  const [memberId, setMemberId] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const options = usePagedOptions(["quick-check", "member-options"], membershipsApi.memberOptions);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(320px,380px)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Combobox
          options={options.items.map((m) => ({ value: m.id, label: m.name }))}
          value={memberId ?? ""}
          selectedLabel={label}
          onChange={(value, option) => {
            setMemberId(value || null);
            setLabel(option?.label ?? "");
          }}
          onSearchChange={options.onSearchChange}
          isLoading={options.isLoading}
          hasMore={options.hasMore}
          onLoadMore={options.loadMore}
          isLoadingMore={options.isLoadingMore}
          placeholder={tr("Search name, code or phone")}
        />
        {memberId ? (
          <QuickCheckCard key={memberId} memberId={memberId} can={can} onEdit={onEditMember} />
        ) : (
          <EmptyState icon={ScanSearch} title={tr("Pick a member")} description={tr("Search above, or click a row in the list.")} />
        )}
      </div>
      <QuickCheckLists
        onPick={(row) => {
          setMemberId(row.memberId);
          setLabel(`${row.memberName} (${row.memberCode})`);
        }}
      />
    </div>
  );
};
