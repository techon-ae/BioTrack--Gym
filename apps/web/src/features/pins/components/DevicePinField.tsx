import React, { useEffect, useRef } from "react";
import { FormField, Input } from "@biometric/ui";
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
 * The User ID of a person being added (it is both employee code and device ID): pre-filled with the next free number, checked as it is
 * typed (format, already taken, machines in the branch that cannot take it).
 */
export const DevicePinField: React.FC<DevicePinFieldProps> = ({ open, value, branchId, onChange }) => {
  const suggestion = useSuggestedPin(open);
  const check = usePinCheck(value, { branchId: branchId || undefined, enabled: open });

  // Fill in the suggestion once per opening, and only into an empty field (never over typing).
  const filled = useRef(false);
  useEffect(() => {
    if (!open) filled.current = false;
  }, [open]);
  useEffect(() => {
    // Wait for the fresh answer: a cached one may be the PIN just given to the last person added.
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
      hint={"The employee code and the ID this person is enrolled under on the device. The next free number is filled in."}
    >
      <Input
        id="register-pin"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="e.g. 1050"
        inputMode="numeric"
        autoComplete="off"
        className="font-mono tracking-wider"
        required
      />
    </FormField>
  );
};
