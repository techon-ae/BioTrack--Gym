import React, { useEffect, useState } from "react";
import { ClipboardCheck, EmptyState, Tabs, TabsContent, TabsList, TabsTrigger } from "@biometric/ui";
import { REQUEST_MODULE, REQUEST_TYPE_LABEL, RequestType } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { usePendingCounts } from "../hooks/useRequests";
import { useUiStore } from "../../../stores/useUiStore";
import { RequestTypeTab, type TypeRights } from "./RequestTypeTab";

const TYPES = Object.values(RequestType);

interface RequestsViewProps {
  can: CanFn;
  /** "My requests": the signed-in employee's own, with no approve buttons. */
  mine: boolean;
}

/**
 * Manual logs, leave, overtime and training. Approvers see the requests in their scope
 * (department, branch or company); employees see and add their own.
 */
export const RequestsView: React.FC<RequestsViewProps> = ({ can, mine }) => {
  // Approvers handle leave on the Employee Leave page; "My requests" keeps it so staff can ask.
  const types = mine ? TYPES : TYPES.filter((t) => t !== "LEAVE" && can(REQUEST_MODULE[t], "read"));
  const counts = usePendingCounts(!mine && types.length > 0);
  // A form filled in by the assistant opens the tab of its type (own requests only).
  const draftType = useUiStore((state) => (mine ? state.requestDraft?.type : undefined));
  const [picked, setPicked] = useState<RequestType | undefined>(draftType);
  useEffect(() => {
    if (draftType) setPicked(draftType);
  }, [draftType]);

  if (types.length === 0) {
    return (
      <EmptyState
        icon={ClipboardCheck}
        title="No request types available"
        description="Your role cannot see manual logs, leave, overtime or training requests."
      />
    );
  }

  const rights = (t: RequestType): TypeRights => ({
    create: can(REQUEST_MODULE[t], "create"),
    decide: can(REQUEST_MODULE[t], "update"),
    revoke: can(REQUEST_MODULE[t], "delete"),
  });

  return (
    <Tabs value={picked && types.includes(picked) ? picked : types[0]} onValueChange={(v) => setPicked(v as RequestType)}>
      <TabsList aria-label="Request type">
        {types.map((t) => {
          const n = counts.data?.[t] ?? 0;
          return (
            <TabsTrigger key={t} value={t}>
              {REQUEST_TYPE_LABEL[t]}
              {!mine && n > 0 && (
                <span
                  className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                  aria-label={`${n} pending`}
                >
                  {n}
                </span>
              )}
            </TabsTrigger>
          );
        })}
      </TabsList>
      {types.map((t) => (
        <TabsContent key={t} value={t} className="pt-5">
          <RequestTypeTab type={t} mine={mine} rights={mine ? { create: true, decide: false, revoke: false } : rights(t)} />
        </TabsContent>
      ))}
    </Tabs>
  );
};
