import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { Combobox, DatePicker, FormDialog, FormField, Input, Select, Skeleton, toast } from "@biometric/ui";
import {
  DESTRUCTIVE_COMMANDS, DEVICE_COMMAND_KINDS, DEVICE_COMMAND_LABEL, deviceCommandSupport, deviceLinkOf, type DeviceCommandKind,
} from "@biometric/shared";
import type { DeviceItem } from "@/features/devices/services/devices.service";
import { membershipsApi } from "@/features/memberships/services/memberships.service";
import { errorMessage } from "@/lib/error-message";
import { formatInstantDateTime } from "@biometric/ui";
import { tr } from "@/i18n";
import { accessKeys } from "../hooks/useAccessControl";
import { usePagedOptions } from "@/lib/usePagedOptions";
import { deviceControlApi, type CommandInput } from "../services/access-control.service";

const ERASE_WORD = "ERASE";

interface Props {
  device: DeviceItem | null;
  onClose: () => void;
}

const STATE_ICON = {
  DONE: <CheckCircle2 className="h-4 w-4 text-ok" aria-hidden="true" />,
  FAILED: <XCircle className="h-4 w-4 text-bad" aria-hidden="true" />,
  PENDING: <Clock className="h-4 w-4 text-ink-3" aria-hidden="true" />,
  SENT: <Clock className="h-4 w-4 text-ink-3" aria-hidden="true" />,
};

/**
 * Everything the website can tell one terminal to do, with the list of what was sent. Only the
 * commands this terminal type can take are offered; the rest are listed with the reason.
 */
export const DeviceControlDialog: React.FC<Props> = ({ device, onClose }) => {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<DeviceCommandKind>("INFO");
  const [seconds, setSeconds] = useState("5");
  const [finger, setFinger] = useState("6");
  const [member, setMember] = useState({ id: "", label: "", search: "" });
  const [opcode, setOpcode] = useState("");
  const [dataHex, setDataHex] = useState("");
  const [line, setLine] = useState("");
  const [erase, setErase] = useState("");
  const [license, setLicense] = useState({ number: "", expires: "" });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!device) return;
    setKind("INFO");
    setSeconds("5");
    setErase("");
    setError(null);
    setMember({ id: "", label: "", search: "" });
    setLicense({ number: device.licenseNumber ?? "", expires: device.licenseExpiresOn ?? "" });
  }, [device]);

  const history = useQuery({
    queryKey: accessKeys.history(device?.id ?? ""),
    queryFn: () => deviceControlApi.history(device!.id),
    enabled: !!device,
    // A push terminal answers a few seconds later: keep looking while the dialog is open.
    refetchInterval: 4000,
  });
  const members = usePagedOptions(["access-control", "member-options"], membershipsApi.memberOptions, { enabled: !!device && kind === "ENROLL" });

  const run = useMutation({
    mutationFn: (input: CommandInput) => deviceControlApi.run(device!.id, input),
    onSuccess: (res) => {
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: accessKeys.history(device!.id) });
      queryClient.invalidateQueries({ queryKey: ["devices"] });
    },
    onError: (err) => {
      toast.error(errorMessage(err, tr("The command failed.")));
      queryClient.invalidateQueries({ queryKey: accessKeys.history(device!.id) });
    },
  });

  if (!device) return null;
  const link = deviceLinkOf(device.protocol ?? "");
  const usable = DEVICE_COMMAND_KINDS.filter((k) => deviceCommandSupport(k, device.protocol ?? "").ok);
  const blocked = DEVICE_COMMAND_KINDS.filter((k) => !deviceCommandSupport(k, device.protocol ?? "").ok);
  const destructive = DESTRUCTIVE_COMMANDS.includes(kind);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const input: CommandInput = { kind };
    if (kind === "OPEN_DOOR") {
      const n = Number(seconds);
      if (!Number.isInteger(n) || n < 1 || n > 255) return setError(tr("The open time is 1 to 255 seconds."));
      input.seconds = n;
    }
    if (kind === "ENROLL") {
      if (!member.id) return setError(tr("Pick the member to enrol."));
      input.memberId = member.id;
      input.finger = Number(finger);
    }
    if (kind === "CUSTOM") {
      if (link === "PUSH") {
        if (!line.trim()) return setError(tr("Type the command to send."));
        input.line = line.trim();
      } else {
        const n = Number(opcode);
        if (!Number.isInteger(n) || n < 1 || n > 65535) return setError(tr("The command number is 1 to 65535."));
        if (!/^([0-9a-fA-F]{2})*$/.test(dataHex.trim())) return setError(tr("The data must be hex bytes such as 0A1B."));
        input.opcode = n;
        input.dataHex = dataHex.trim();
      }
    }
    if (destructive) {
      if (erase.trim().toUpperCase() !== ERASE_WORD) return setError(tr("Type {word} to confirm.", { word: ERASE_WORD }));
      input.confirm = true;
    }
    if (kind === "EDIT_LICENSE") {
      input.licenseNumber = license.number.trim();
      input.licenseExpiresOn = license.expires || undefined;
    }
    run.mutate(input);
  };

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={tr("Control {name}", { name: device.name })}
      description={link === "TCP" ? tr("The server connects to this terminal and sends the command now.") : tr("This terminal takes the command on its next poll.")}
      size="md"
      onSubmit={submit}
      submitLabel={tr("Send")}
      isLoading={run.isPending}
      footerNote={error ? <span className="text-bad">{error}</span> : undefined}
    >
      <div className="space-y-4">
        <Select label={tr("Command")} value={kind} onChange={(e) => setKind(e.target.value as DeviceCommandKind)}>
          {usable.map((k) => (
            <option key={k} value={k}>{tr(DEVICE_COMMAND_LABEL[k])}</option>
          ))}
        </Select>

        {kind === "OPEN_DOOR" && <Input label={tr("Seconds open")} inputMode="numeric" value={seconds} onChange={(e) => setSeconds(e.target.value)} />}
        {kind === "ENROLL" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label={tr("Member")} required>
              <Combobox
                options={members.items.map((m) => ({ value: m.id, label: m.name }))}
                value={member.id}
                selectedLabel={member.label}
                onChange={(value, option) => setMember((m) => ({ ...m, id: value, label: option?.label ?? "" }))}
                onSearchChange={members.onSearchChange}
                isLoading={members.isLoading}
                hasMore={members.hasMore}
                onLoadMore={members.loadMore}
                isLoadingMore={members.isLoadingMore}
                placeholder={tr("Search name, code or phone")}
              />
            </FormField>
            <Select label={tr("Finger")} value={finger} onChange={(e) => setFinger(e.target.value)}>
              {Array.from({ length: 10 }, (_, i) => (
                <option key={i} value={i}>{tr("Finger {n}", { n: i })}</option>
              ))}
            </Select>
          </div>
        )}
        {kind === "CUSTOM" && link === "PUSH" && (
          <Input label={tr("Command line")} placeholder="SET OPTIONS Delay=20" value={line} onChange={(e) => setLine(e.target.value)} maxLength={500} />
        )}
        {kind === "CUSTOM" && link !== "PUSH" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label={tr("Command number")} inputMode="numeric" value={opcode} onChange={(e) => setOpcode(e.target.value)} />
            <Input label={tr("Data (hex)")} placeholder="0A1B" value={dataHex} onChange={(e) => setDataHex(e.target.value)} />
          </div>
        )}
        {destructive && (
          <div className="space-y-1">
            <Input label={tr("Type {word} to confirm", { word: ERASE_WORD })} value={erase} onChange={(e) => setErase(e.target.value)} />
            <p className="text-xs text-bad">{tr("This erases data on the terminal and cannot be undone.")}</p>
          </div>
        )}
        {kind === "EDIT_LICENSE" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label={tr("License number")} value={license.number} onChange={(e) => setLicense((l) => ({ ...l, number: e.target.value }))} />
            <FormField label={tr("Expires on")}>
              <DatePicker value={license.expires} onChange={(v) => setLicense((l) => ({ ...l, expires: v }))} clearable />
            </FormField>
          </div>
        )}

        {blocked.length > 0 && (
          <details className="text-xs text-ink-2">
            <summary className="cursor-pointer">{tr("Not available for this terminal ({n})", { n: blocked.length })}</summary>
            <ul className="mt-1 list-disc space-y-0.5 ps-4">
              {blocked.map((k) => (
                <li key={k}>{`${tr(DEVICE_COMMAND_LABEL[k])}: ${tr(deviceCommandSupport(k, device.protocol ?? "").reason ?? "")}`}</li>
              ))}
            </ul>
          </details>
        )}

        <div>
          <h3 className="mb-1.5 text-xs font-semibold text-ink-3">{tr("Recent commands")}</h3>
          {history.isLoading ? (
            <Skeleton className="h-16 w-full" />
          ) : (history.data ?? []).length === 0 ? (
            <p className="text-sm text-ink-2">{tr("Nothing has been sent to this terminal yet.")}</p>
          ) : (
            <ul className="max-h-48 space-y-1.5 overflow-y-auto">
              {history.data!.map((c) => (
                <li key={c.id} className="flex gap-2 text-sm">
                  <span className="mt-0.5 shrink-0">{STATE_ICON[c.state]}</span>
                  <span className="min-w-0">
                    <span className="font-medium text-ink">{tr(c.label)}</span>
                    <span className="ms-2 text-xs text-ink-3">{formatInstantDateTime(c.createdAt, { seconds: true })}{c.requestedBy ? ` . ${c.requestedBy}` : ""}</span>
                    {c.result && <span className="block break-words text-xs text-ink-2">{c.result}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </FormDialog>
  );
};
