import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, ChevronDown, Clock, Cpu, FileText, MessageSquare, Plane } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@biometric/ui";
import type { AssistantAction } from "@biometric/shared";
import { useUiStore } from "../../../stores/useUiStore";
import type { CanFn } from "../../auth/lib/permissions";
import { useAssistantChat, useAssistantStatus } from "../hooks/useAssistantChat";
import { AssistantPanel, type ExampleQuestion } from "./AssistantPanel";

/** Questions offered on an empty chat, picked by what the person may see. */
function examplesFor(can: CanFn, hasOwnRecords: boolean): ExampleQuestion[] {
  const staff = [
    can("daily_attendance", "read") && { text: "Who was late yesterday?", icon: Clock },
    can("leave_requests", "read") && { text: "Which requests are waiting?", icon: FileText },
    can("devices", "read") && { text: "Are any devices offline?", icon: Cpu },
  ];
  const own = hasOwnRecords
    ? [
        { text: "How many leave days do I have left?", icon: Plane },
        { text: "What is my shift this week?", icon: CalendarDays },
      ]
    : [];
  return [...staff.filter((q): q is ExampleQuestion => Boolean(q)), ...own].slice(0, 4);
}

/**
 * The assistant: a round button in the bottom right corner that opens the chat above it.
 * Shown only when the server has a key and the company switched it on.
 */
export const AssistantWidget: React.FC<{ can: CanFn; hasOwnRecords: boolean }> = ({ can, hasOwnRecords }) => {
  const [open, setOpen] = useState(false);
  const status = useAssistantStatus();
  // The chat lives here, so closing the popup keeps it.
  const chat = useAssistantChat();
  const navigate = useNavigate();
  const setRequestDraft = useUiStore((state) => state.setRequestDraft);
  if (!status.data?.available || !status.data.enabled) return null;

  /** Opens the page, or the person's own request form filled in. The chat is kept. */
  const act = (action: AssistantAction) => {
    if (action.kind === "request") setRequestDraft(action.draft);
    setOpen(false);
    navigate(action.kind === "page" ? `/${action.to}` : "/my-requests");
  };

  const label = open ? "Close help" : "Open help";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          // Small and tight in the corner, so it stays clear of the page buttons under a table.
          className="fixed bottom-3 right-3 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-white !shadow-float transition-transform hover:scale-105 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/30"
        >
          {open ? <ChevronDown className="h-5 w-5" /> : <MessageSquare className="h-5 w-5" />}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={12}
        aria-label="BioTrack Help"
        className="z-[45] flex h-[min(620px,calc(100dvh-6rem))] w-[400px] flex-col overflow-hidden border-slate-200 p-0"
        // A chat stays open while the person reads or works on the page behind it.
        onInteractOutside={(e) => e.preventDefault()}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          document.getElementById("assistant-question")?.focus();
        }}
      >
        <AssistantPanel onClose={() => setOpen(false)} chat={chat} examples={examplesFor(can, hasOwnRecords)} onAction={act} />
      </PopoverContent>
    </Popover>
  );
};
