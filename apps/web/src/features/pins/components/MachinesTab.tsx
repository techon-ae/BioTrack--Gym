import React, { useState } from "react";
import { Button, Card, ConfirmDialog, EmptyState, Info, RefreshCw, Switch, Tablet } from "@biometric/ui";
import type { MachineSync } from "@biometric/shared";
import { useMachines, usePinMutations } from "../hooks/usePins";
import { shortDateTime } from "./parts";

interface MachinesTabProps {
  canManage: boolean;
}

type Pending = { machine: MachineSync; on: boolean } | null;

/** Which machines receive employees from the software, and how far each one is. */
export const MachinesTab: React.FC<MachinesTabProps> = ({ canManage }) => {
  const machines = useMachines(true);
  const { setSync, resend } = usePinMutations();
  const [pending, setPending] = useState<Pending>(null);

  if (machines.isError) {
    return (
      <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        Could not load machines. Check your connection and try again.
      </p>
    );
  }
  if (!machines.isLoading && (machines.data?.length ?? 0) === 0) {
    return <EmptyState icon={Tablet} title="No machines yet" description="Add a machine on the Devices page first." />;
  }

  const confirm = () => {
    if (!pending) return;
    setSync.mutate({ deviceId: pending.machine.deviceId, on: pending.on }, { onSettled: () => setPending(null) });
  };

  return (
    <div className="space-y-3">
      <p className="flex items-start gap-2 text-sm text-slate-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        When a machine receives employees, everyone in its branch is added with their PIN and name, PIN changes are
        updated, and leavers are removed. Fingers and faces are still enrolled on the machine itself.
      </p>
      <ul className="grid gap-3 lg:grid-cols-2">
        {(machines.data ?? []).map((m) => (
          <li key={m.deviceId}>
            <MachineCard
              machine={m}
              canManage={canManage}
              onToggle={(on) => setPending({ machine: m, on })}
              onResend={() => resend.mutate(m.deviceId)}
              resending={resend.isPending && resend.variables === m.deviceId}
            />
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(o) => !o && setPending(null)}
        title={pending?.on ? `Send employees to ${pending.machine.name}?` : `Stop sending employees to ${pending?.machine.name}?`}
        description={
          pending?.on
            ? "Everyone in this branch will be added to the machine with their PIN and name the next time it connects. People with the same PIN already on the machine get the new name. Machine admins keep their admin rights."
            : "The software stops changing this machine. People already on it stay on it, and leavers are no longer removed."
        }
        confirmLabel={pending?.on ? "Send employees" : "Stop sending"}
        variant={pending?.on ? "primary" : "danger"}
        isLoading={setSync.isPending}
        onConfirm={confirm}
      />
    </div>
  );
};

interface MachineCardProps {
  machine: MachineSync;
  canManage: boolean;
  onToggle: (on: boolean) => void;
  onResend: () => void;
  resending: boolean;
}

const MachineCard: React.FC<MachineCardProps> = ({ machine: m, canManage, onToggle, onResend, resending }) => {
  const c = m.counts;
  const on = m.syncUsers;
  const pull = m.connectionMode === "PULL";
  const switchId = `sync-${m.deviceId}`;
  return (
    <Card className="h-full border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-900">{m.name}</p>
          <p className="truncate text-xs text-slate-500">
            {m.branchName ?? "-"}, {m.connectionMode === "PULL" ? "server connects to it" : "connects to the server"}
            {m.lastSeenAt ? `, last seen ${shortDateTime(m.lastSeenAt)}` : ", never seen"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <label htmlFor={switchId} className="text-xs text-slate-600">
            Send employees
          </label>
          <Switch
            id={switchId}
            checked={on}
            disabled={!canManage || (pull && !on)}
            onCheckedChange={(v) => onToggle(Boolean(v))}
          />
        </div>
      </div>
      {pull && !on && m.limitation && <p className="mt-3 text-xs text-slate-500">{m.limitation}</p>}

      {on && (
        <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
          <Count label="On machine" value={c.DONE} tone="text-emerald-700" />
          <Count label="Sending" value={c.PENDING + c.SENT} tone="text-amber-700" />
          <Count label="Problems" value={c.FAILED + c.UNSUPPORTED} tone="text-rose-700" />
        </dl>
      )}
      {on && m.limitation && <p className="mt-3 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">{m.limitation}</p>}
      {on && canManage && !pull && (
        <div className="mt-3 flex justify-end">
          <Button variant="outline" size="sm" onClick={onResend} isLoading={resending} className="gap-1.5 text-xs">
            <RefreshCw className="h-3.5 w-3.5" />
            Send everyone again
          </Button>
        </div>
      )}
    </Card>
  );
};

const Count: React.FC<{ label: string; value: number; tone: string }> = ({ label, value, tone }) => (
  <div className="flex flex-col-reverse rounded-lg bg-slate-50 px-2 py-2">
    <dt className="text-[11px] text-slate-500">{label}</dt>
    <dd className={`text-lg font-semibold tabular-nums ${value > 0 ? tone : "text-slate-400"}`}>{value}</dd>
  </div>
);
