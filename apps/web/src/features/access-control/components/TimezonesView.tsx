import React, { useMemo, useState } from "react";
import { Send } from "lucide-react";
import { Button, FormField, FormSection, Input, toast, type ColumnDef } from "@biometric/ui";
import { WEEKDAY_NAMES, windowsProblem, type AccessWindowInput } from "@biometric/shared";
import { SetupListShell } from "@/features/gym-setup/components/SetupListShell";
import type { SetupViewProps } from "@/features/gym-setup/components/setup-view-props";
import { errorMessage } from "@/lib/error-message";
import { tr } from "@/i18n";
import { useTimezones } from "../hooks/useAccessControl";
import { timezonesApi, type AccessTimezoneInput, type AccessTimezoneItem } from "../services/access-control.service";
import { BatchResultDialog } from "./BatchResultDialog";
import type { BatchResult } from "../services/access-control.service";

interface DayForm {
  on: boolean;
  from: string;
  to: string;
}
interface Form {
  name: string;
  days: DayForm[];
  isActive: boolean;
}

const EMPTY_DAYS: DayForm[] = Array.from({ length: 7 }, () => ({ on: true, from: "06:00", to: "23:00" }));

const toForm = (t: AccessTimezoneItem): Form => ({
  name: t.name,
  isActive: t.isActive,
  days: Array.from({ length: 7 }, (_, d) => {
    const w = t.windows.find((x) => x.day === d);
    return w ? { on: true, from: w.from, to: w.to } : { on: false, from: "06:00", to: "23:00" };
  }),
});

function toInput(f: Form): { input: AccessTimezoneInput } | { error: string } {
  if (!f.name.trim()) return { error: "Enter a name." };
  const windows: AccessWindowInput[] = f.days.flatMap((d, day) => (d.on ? [{ day, from: d.from, to: d.to }] : []));
  const problem = windowsProblem(windows);
  if (problem) return { error: problem };
  return { input: { name: f.name.trim(), windows, isActive: f.isActive } };
}

/** The hours members may come in, and sending them to the terminals. */
export const TimezonesView: React.FC<SetupViewProps> = ({ can }) => {
  const list = useTimezones();
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<BatchResult | null>(null);

  const send = async (id?: string) => {
    setSending(true);
    try {
      setResult(await timezonesApi.exportToDevices(id));
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not send the hours.")));
    } finally {
      setSending(false);
    }
  };

  const columns = useMemo<ColumnDef<AccessTimezoneItem, unknown>[]>(
    () => [
      { accessorKey: "name", header: tr("Hours"), cell: ({ row }) => <span className="font-medium text-ink">{row.original.name}</span> },
      { accessorKey: "text", header: tr("Open") },
      { accessorKey: "slot", header: tr("Slot"), meta: { label: tr("Terminal slot") } },
      { accessorKey: "plansCount", header: tr("Plans") },
      { accessorKey: "doorsCount", header: tr("Doors") },
    ],
    []
  );

  return (
    <>
      <SetupListShell<AccessTimezoneItem, Form>
        noun="access hours"
        items={list.items}
        isLoading={list.isLoading}
        columns={columns}
        emptyForm={{ name: "", days: EMPTY_DAYS, isActive: true }}
        toForm={toForm}
        toInput={toInput}
        withActive={(t, isActive) => ({ name: t.name, windows: t.windows, isActive })}
        save={list.save as never}
        remove={list.remove}
        canCreate={can("timezones", "create")}
        canUpdate={can("timezones", "update")}
        canDelete={can("timezones", "delete")}
        dialogSize="md"
        headerExtra={
          can("timezones", "update") && (
            <Button variant="secondary" className="gap-1.5" disabled={sending} onClick={() => send()}>
              <Send className="w-3.5 h-3.5" />
              {tr("Send to devices")}
            </Button>
          )
        }
        extraActions={(t) => (can("timezones", "update") ? [{ label: tr("Send to devices"), icon: Send, onSelect: () => void send(t.id) }] : [])}
        renderForm={(f, set) => (
          <FormSection>
            <Input label={tr("Name")} required value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />
            <FormField label={tr("Open hours")} hint={tr("A terminal keeps one window per day. Untick a day to keep it closed.")}>
              <div className="space-y-1.5">
                {f.days.map((d, i) => (
                  <div key={i} className="grid grid-cols-[7.5rem_1fr_1fr] items-center gap-2">
                    <label className="flex items-center gap-2 text-sm text-ink">
                      <input
                        type="checkbox"
                        checked={d.on}
                        onChange={(e) => set({ ...f, days: f.days.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)) })}
                      />
                      {tr(WEEKDAY_NAMES[i])}
                    </label>
                    <Input aria-label={tr("From")} type="time" disabled={!d.on} value={d.from} onChange={(e) => set({ ...f, days: f.days.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)) })} />
                    <Input aria-label={tr("To")} type="time" disabled={!d.on} value={d.to} onChange={(e) => set({ ...f, days: f.days.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)) })} />
                  </div>
                ))}
              </div>
            </FormField>
          </FormSection>
        )}
      />
      <BatchResultDialog result={result} title={tr("Access hours sent")} onClose={() => setResult(null)} />
    </>
  );
};
