import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
} from "@biometric/ui";
import { pinProblem } from "@biometric/shared";
import { usePinCheck, usePinMutations, useSuggestedPin } from "../hooks/usePins";
import { PinText } from "./parts";

export interface PinTarget {
  employeeId: string;
  name: string;
  pin: string;
}

interface ChangePinDialogProps {
  target: PinTarget | null;
  onClose: () => void;
}

/** Give someone a new PIN, with the next free one suggested and live checks as they type. */
export const ChangePinDialog: React.FC<ChangePinDialogProps> = ({ target, onClose }) => {
  const open = target !== null;
  const [pin, setPin] = useState("");
  const suggestion = useSuggestedPin(open);
  const { change } = usePinMutations();
  const check = usePinCheck(pin, { employeeId: target?.employeeId, enabled: open });

  useEffect(() => {
    if (open) setPin("");
  }, [open, target?.employeeId]);

  const trimmed = pin.trim();
  const localProblem = trimmed ? pinProblem(trimmed) : null;
  const same = target !== null && trimmed === target.pin;
  const taken = check.data?.takenBy;
  const error =
    localProblem ??
    (same ? "This is already their PIN." : null) ??
    (taken && check.settled ? `PIN ${trimmed} already belongs to ${taken.name ?? "someone outside your access"}.` : null);
  const canSave = !!trimmed && !error && check.settled && !check.isError;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || !canSave) return;
    change.mutate({ employeeId: target.employeeId, pin: trimmed }, { onSuccess: onClose });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent dark={false} className="max-w-md">
        <DialogHeader>
          <DialogTitle>Change PIN</DialogTitle>
          <DialogDescription>
            {target ? (
              <>
                {target.name} now uses <PinText pin={target.pin} className="text-xs" />. The machines are updated by
                themselves.
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4 pt-2">
          <FormField label="New PIN" htmlFor="new-pin" required error={trimmed ? (error ?? undefined) : undefined}>
            <div className="flex gap-2">
              <Input
                id="new-pin"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                placeholder={suggestion.data?.pin ?? "e.g. 1050"}
                className="font-mono tracking-wider"
              />
              {suggestion.data && (
                <Button type="button" variant="outline" onClick={() => setPin(suggestion.data.pin)} className="shrink-0">
                  Use {suggestion.data.pin}
                </Button>
              )}
            </div>
          </FormField>

          {check.settled && (check.data?.warnings.length ?? 0) > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
              <p className="flex items-center gap-2 font-medium">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                Some machines cannot take this PIN
              </p>
              <ul className="mt-1 list-disc pl-6 text-xs">
                {check.data!.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-xs leading-relaxed text-slate-500">
            The finger or face stored on a machine belongs to the old PIN. After the change, enrol it again on the
            machine. Earlier punches that arrived with the new PIN while nobody owned it will count for this person.
          </p>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button variant="outline" size="sm" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" disabled={!canSave} isLoading={change.isPending}>
              Save PIN
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
