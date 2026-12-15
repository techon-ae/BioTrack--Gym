import React, { useState } from "react";
import { MessageCircle } from "lucide-react";
import { Button, Card, EmptyState, FormField, Input, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger, ToggleGroup, ToggleGroupItem, toast } from "@biometric/ui";
import { tr } from "@/i18n";
import { useDraft, useWhatsAppSettings } from "../hooks/useSettings";
import { TEMPLATE_KEYS, type WhatsAppSettings, type WhatsAppSettingsInput } from "../services/settings.types";
import { validateWhatsApp, type Problems } from "../lib/validate";
import { SaveBar, SettingSection, SettingSwitchRow } from "./SettingParts";
import { TemplateEditor } from "./TemplateEditor";
import { WhatsAppLogTab } from "./WhatsAppLogTab";

type TabId = "connection" | "reminders" | "templates" | "log";

const REMINDER_DAYS = [1, 2, 3, 5, 7, 10, 14, 30];

/** The settings in the shape the server takes (the API key only when typed). */
function toInput(draft: WhatsAppSettings, apiKey: string): WhatsAppSettingsInput {
  const { hasApiKey: _hasApiKey, ...rest } = draft;
  return { ...rest, ...(apiKey ? { apiKey } : {}) };
}

/** Which tab holds a mistake, so saving can jump to it. */
function tabOf(path: string): TabId {
  if (path === "apiUrl" || path === "countryCode") return "connection";
  if (path.endsWith("Template")) return "templates";
  return "reminders";
}

/** Company admin: gateway, when reminders go out, and the message texts the worker sends. */
export const WhatsAppView: React.FC = () => {
  const wa = useWhatsAppSettings();
  const { draft, setDraft, changed, reset } = useDraft(wa.settings);
  const [tab, setTab] = useState<TabId>("connection");
  const [apiKey, setApiKey] = useState("");
  const [removeKey, setRemoveKey] = useState(false);
  const [problems, setProblems] = useState<Problems>({});

  if (wa.isError) {
    return (
      <Card>
        <EmptyState
          icon={MessageCircle}
          title={tr("Could not load the WhatsApp settings")}
          description={tr("Check your connection and try again.")}
          action={<Button size="sm" variant="outline" onClick={() => void wa.refetch()}>{tr("Try again")}</Button>}
        />
      </Card>
    );
  }
  if (!draft) return <Skeleton className="h-96 max-w-3xl rounded-3xl" />;

  const dirty = changed || apiKey !== "" || removeKey;
  const err = (path: string) => (problems[path] ? tr(problems[path]) : undefined);
  const set = (patch: Partial<WhatsAppSettings>) => setDraft({ ...draft, ...patch });
  const clear = () => {
    reset();
    setApiKey("");
    setRemoveKey(false);
    setProblems({});
  };

  const save = () => {
    // An empty key text removes the saved key on the server.
    const input = toInput(draft, apiKey);
    if (removeKey && !apiKey) input.apiKey = "";
    const found = validateWhatsApp(input);
    if (input.enabled && !apiKey && !draft.hasApiKey) found.apiKey = "Enter the API key before turning WhatsApp on.";
    if (input.enabled && removeKey && !apiKey) found.apiKey = "Enter a new API key, or turn WhatsApp off.";
    setProblems(found);
    const first = Object.keys(found)[0];
    if (first) {
      setTab(first === "apiKey" ? "connection" : tabOf(first));
      return toast.error(tr("Fix the highlighted fields first."));
    }
    wa.save.mutate(input, { onSuccess: clear });
  };

  const setDays = (days: string[]) => set({ remindDays: days.map(Number).sort((a, b) => b - a) });
  const keyPlaceholder = removeKey ? tr("The saved key will be removed.") : draft.hasApiKey ? tr("Saved. Type to change it.") : "";

  return (
    <div className="max-w-3xl space-y-5">
      <Card className="p-6">
        <Tabs value={tab} onValueChange={(v) => setTab(v as TabId)}>
          <TabsList aria-label={tr("WhatsApp sections")}>
            <TabsTrigger value="connection">{tr("Connection")}</TabsTrigger>
            <TabsTrigger value="reminders">{tr("Reminders and report")}</TabsTrigger>
            <TabsTrigger value="templates">{tr("Messages")}</TabsTrigger>
            <TabsTrigger value="log">{tr("Sent messages")}</TabsTrigger>
          </TabsList>

          <TabsContent value="connection" className="mt-6 space-y-8">
            <SettingSwitchRow
              title={tr("Send WhatsApp messages")}
              description={tr("Master switch. Off means nothing is sent, whatever is set below.")}
              checked={draft.enabled}
              onChange={(enabled) => set({ enabled })}
            />
            <SettingSection title={tr("WhatsApp service")} description={tr("The address and key your WhatsApp provider gave you.")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Input label={tr("API address")} value={draft.apiUrl} onChange={(e) => set({ apiUrl: e.target.value })} placeholder="https://api.example.com/send" error={err("apiUrl")} />
                </div>
                <div>
                  <Input
                    label={tr("API key")}
                    type="password"
                    value={apiKey}
                    onChange={(e) => {
                      setApiKey(e.target.value);
                      setRemoveKey(false);
                    }}
                    placeholder={keyPlaceholder}
                    autoComplete="new-password"
                    error={err("apiKey")}
                  />
                  {draft.hasApiKey && !removeKey && !apiKey && (
                    <button type="button" className="mt-1 text-[12px] text-ink-3 underline hover:text-bad" onClick={() => setRemoveKey(true)}>
                      {tr("Remove the saved key")}
                    </button>
                  )}
                </div>
                <Input
                  label={tr("Country code")}
                  value={draft.countryCode}
                  onChange={(e) => set({ countryCode: e.target.value.replace(/\D/g, "") })}
                  placeholder="971"
                  helperText={tr("Added to numbers saved without one. Digits only, no plus sign.")}
                  error={err("countryCode")}
                />
              </div>
            </SettingSection>
          </TabsContent>

          <TabsContent value="reminders" className="mt-6 space-y-8">
            {!draft.enabled && (
              <p role="note" className="rounded-xl bg-amber-50 px-4 py-3 text-[13px] text-amber-800">
                {tr("WhatsApp sending is off, so none of these are sent. Turn it on in the Connection tab.")}
              </p>
            )}
            <SettingSection title={tr("What to send")} description={tr("Switch each kind of message on or off. Each is sent at most once for a membership.")}>
              <div className="divide-y divide-line">
                <SettingSwitchRow title={tr("Membership reminders")} description={tr("To members whose membership is about to end, on the days chosen below.")} checked={draft.sendReminders} onChange={(sendReminders) => set({ sendReminders })} />
                <SettingSwitchRow title={tr("Balance reminder")} description={tr("With the first reminder, to members who still owe money.")} checked={draft.sendBalance} onChange={(sendBalance) => set({ sendBalance })} />
                <SettingSwitchRow title={tr("Renewal message")} description={tr("The day after a membership ended and was not renewed.")} checked={draft.sendRenewal} onChange={(sendRenewal) => set({ sendRenewal })} />
                <SettingSwitchRow title={tr("Daily report to the manager")} description={tr("A short summary at the time set below. Needs the manager's number.")} checked={draft.sendDailyReport} onChange={(sendDailyReport) => set({ sendDailyReport })} />
              </div>
            </SettingSection>

            <SettingSection title={tr("Reminders")} description={tr("Sent once a day at this time (your company's time zone) to members whose membership is about to end, ended yesterday, or who owe money.")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label={tr("Days before the end")} error={err("remindDays")}>
                  <ToggleGroup type="multiple" value={draft.remindDays.map(String)} onValueChange={setDays} aria-label={tr("Days before the end")}>
                    {REMINDER_DAYS.map((d) => (
                      <ToggleGroupItem key={d} value={String(d)} className="h-8 min-w-10 px-2.5">
                        {d}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </FormField>
                <Input label={tr("Send at")} type="time" value={draft.remindTime} onChange={(e) => set({ remindTime: e.target.value })} error={err("remindTime")} />
              </div>
            </SettingSection>

            <SettingSection title={tr("Daily report to the manager")} description={tr("A short summary sent once a day. Leave the number empty for no report.")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label={tr("Manager's WhatsApp number")} value={draft.managerPhone} onChange={(e) => set({ managerPhone: e.target.value })} placeholder="+971 50 000 0000" error={err("managerPhone")} />
                <Input label={tr("Send at")} type="time" value={draft.dailyReportTime} onChange={(e) => set({ dailyReportTime: e.target.value })} error={err("dailyReportTime")} />
              </div>
            </SettingSection>
          </TabsContent>

          <TabsContent value="templates" className="mt-6 space-y-4">
            <p className="text-[13px] text-ink-3">{tr("Write the messages once. The words in ~tildes~ are replaced for each member when the message is sent.")}</p>
            {TEMPLATE_KEYS.map((key) => (
              <TemplateEditor key={key} name={key} value={draft[key]} onChange={(text) => set({ [key]: text })} error={problems[key]} />
            ))}
          </TabsContent>
          <TabsContent value="log" className="mt-6">
            <WhatsAppLogTab enabled={draft.enabled} />
          </TabsContent>
        </Tabs>
      </Card>
      <SaveBar visible={dirty} saving={wa.save.isPending} onSave={save} onDiscard={clear} />
    </div>
  );
};
