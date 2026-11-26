import React, { useEffect, useRef, useState } from "react";
import { Button, FormField, Input } from "@biometric/ui";
import { pinProblem } from "@biometric/shared";
import { usePinCheck, useSuggestedPin } from "../hooks/usePins";

interface DevicePinFieldProps {
  /** Whether the form is open (the suggestion is fetched fresh each time). */
  open: boolean;
  value: string;
  /** Branch of the person being added, for machine warnings. */
  branchId: string;
  onChange: (pin: string) => void;
}

/**
 * The User ID of a person being added (it is both employee code and device ID). It is generated: the next free
 * number is filled in and locked. "Enter my own" unlocks it, and then it is checked as it is typed (format,
 * already taken, machines in the branch that cannot take it).
 */
export const DevicePinField: React.FC<DevicePinFieldProps> = ({ open, value, branchId, onChange }) => {
  const suggestion = useSuggestedPin(open);
  const check = usePinCheck(value, { branchId: branchId || undefined, enabled: open });

  // Fill in the suggestion once per opening, and only into an empty field (never over typing).
  const filled = useRef(false);
  // Locked while the number is generated; unlocked to type one's own.
  const [manual, setManual] = useState(false);
  useEffect(() => {
    if (!open) {
      filled.current = false;
      setManual(false);
    }
  }, [open]);
  useEffect(() => {
    // Wait for the fresh answer: a cached one may be the ID just given to the last person added.
    if (!open || filled.current || !suggestion.data || suggestion.isFetching) return;
    filled.current = true;
    if (!value) onChange(suggestion.data.pin);
  }, [open, suggestion.data, suggestion.isFetching, value, onChange]);

  const pin = value.trim();
  const taken = check.settled ? check.data?.takenBy : null;
  const error =
    (pin ? pinProblem(pin) : null) ??
    (taken ? `Already used by ${taken.name ?? "someone outside your access"}.` : null) ??
    undefined;
  const warning = check.settled ? check.data?.warnings[0] : undefined;
  // A machine in the branch that cannot take this ID means the person would never reach it, so it blocks saving.
  const blocking = error ?? warning;

  useEffect(() => {
    (document.getElementById("register-pin") as HTMLInputElement | null)?.setCustomValidity(blocking ?? "");
  }, [blocking]);

  return (
    <FormField
      label="User ID"
      htmlFor="register-pin"
      required
      error={blocking}
      hint={
        manual
          ? "Up to 9 characters. Letters need a ZKTeco device with alphanumeric User ID switched on; other devices take digits only. It must not belong to anyone else."
          : "Generated automatically: the next free number. It is also the ID on the device, and it cannot be changed later."
      }
    >
      <div className="flex gap-2">
        <Input
          id="register-pin"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={suggestion.isFetching ? "Generating..." : "e.g. 1050"}
          inputMode={manual ? "text" : "numeric"}
          autoComplete="off"
          readOnly={!manual}
          className={`font-mono tracking-wider ${manual ? "" : "bg-slate-50 text-ink-2"}`}
          required
        />
        {manual ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 shrink-0"
            onClick={() => {
              setManual(false);
              if (suggestion.data) onChange(suggestion.data.pin);
            }}
          >
            Auto
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm" className="h-9 shrink-0" onClick={() => setManual(true)}>
            Enter my own
          </Button>
        )}
      </div>
    </FormField>
  );
};
