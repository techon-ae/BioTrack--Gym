import React, { useState } from "react";
import { Settings2 } from "lucide-react";
import { Button, Card, EmptyState, Skeleton, toast } from "@biometric/ui";
import { tr } from "@/i18n";
import { useDraft, useSystemSettings } from "../hooks/useSettings";
import { validateSystem, type Problems } from "../lib/validate";
import type { SystemSettings, SystemSettingsInput } from "../services/settings.types";
import { MembersTab } from "./MembersTab";
import { SaveBar } from "./SettingParts";

const toInput = (draft: SystemSettings): SystemSettingsInput => ({ general: draft.general, members: draft.members, devices: draft.devices });

/** Company admin: company and tax details, email, member rules and device options in one page. */
export const SystemSettingsView: React.FC = () => {
  const system = useSystemSettings();
  const { draft, setDraft, changed, reset } = useDraft(system.settings);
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
    if (Object.keys(found).length > 0) return toast.error(tr("Fix the highlighted fields first."));
    system.save.mutate(input);
  };

  return (
    <div className="max-w-3xl space-y-5">
      <Card className="p-6">
        <MembersTab value={draft.members} onChange={(members) => setDraft({ ...draft, members })} problems={problems} />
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
