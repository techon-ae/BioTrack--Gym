import React, { useState } from "react";
import { Settings2 } from "lucide-react";
import { Button, Card, EmptyState, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger, toast } from "@biometric/ui";
import { tr } from "@/i18n";
import { useDraft, useSystemSettings } from "../hooks/useSettings";
import { validateSystem, type Problems } from "../lib/validate";
import type { SystemSettings, SystemSettingsInput } from "../services/settings.types";
import { DevicesTab } from "./DevicesTab";
import { GeneralTab } from "./GeneralTab";
import { MembersTab } from "./MembersTab";
import { LocalOnlyNotice, SaveBar } from "./SettingParts";

type TabId = "general" | "members" | "devices";

const toInput = (draft: SystemSettings): SystemSettingsInput => ({ general: draft.general, members: draft.members, devices: draft.devices });

/** Company admin: company and tax details, email, member rules and device options in one page. */
export const SystemSettingsView: React.FC = () => {
  const system = useSystemSettings();
  const { draft, setDraft, changed, reset } = useDraft(system.settings);
  const [tab, setTab] = useState<TabId>("general");
  const [problems, setProblems] = useState<Problems>({});

  if (system.isError) {
    return (
      <Card>
        <EmptyState
          icon={Settings2}
          title={tr("Could not load the settings")}
          description={tr("Check your connection and try again.")}
          action={<Button size="sm" variant="outline" onClick={() => void system.refetch()}>{tr("Try again")}</Button>}
        />
      </Card>
    );
  }
  if (!draft) return <Skeleton className="h-96 max-w-3xl rounded-3xl" />;

  const dirty = changed;
  const save = () => {
    const input = toInput(draft);
    const found = validateSystem(input);
    setProblems(found);
    const first = Object.keys(found)[0];
    if (first) {
      // Show the tab that holds the first mistake.
      setTab(first.startsWith("members.") ? "members" : first.startsWith("devices.") ? "devices" : "general");
      return toast.error(tr("Fix the highlighted fields first."));
    }
    system.save.mutate(input);
  };

  return (
    <div className="max-w-3xl space-y-5">
      <Card className="p-6">
        <Tabs value={tab} onValueChange={(v) => setTab(v as TabId)}>
          <TabsList aria-label={tr("System settings sections")}>
            <TabsTrigger value="general">{tr("General")}</TabsTrigger>
            <TabsTrigger value="members">{tr("Members and subscriptions")}</TabsTrigger>
            <TabsTrigger value="devices">{tr("Devices")}</TabsTrigger>
          </TabsList>
          <TabsContent value="general" className="mt-6">
            <LocalOnlyNotice />
            <div className="mt-5" />
            <GeneralTab
              value={draft.general}
              onChange={(general) => setDraft({ ...draft, general })}
              problems={problems}
            />
          </TabsContent>
          <TabsContent value="members" className="mt-6">
            <MembersTab value={draft.members} onChange={(members) => setDraft({ ...draft, members })} problems={problems} />
          </TabsContent>
          <TabsContent value="devices" className="mt-6">
            <LocalOnlyNotice />
            <div className="mt-5" />
            <DevicesTab value={draft.devices} onChange={(devices) => setDraft({ ...draft, devices })} problems={problems} />
          </TabsContent>
        </Tabs>
      </Card>
      <SaveBar
        visible={dirty}
        saving={system.save.isPending}
        onSave={save}
        onDiscard={() => {
          reset();
          setProblems({});
        }}
      />
    </div>
  );
};
