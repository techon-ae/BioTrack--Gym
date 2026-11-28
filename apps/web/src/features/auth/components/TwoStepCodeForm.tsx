import React, { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@biometric/ui";
import { AUTH_BUTTON } from "./AuthLayout";
import { LoginField } from "./LoginField";

/** The second sign-in step: the code from the authenticator app, or a recovery code. */
export const TwoStepCodeForm: React.FC<{
  disabled: boolean;
  onSubmit: (code: string) => void;
  onBack: () => void;
}> = ({ disabled, onSubmit, onBack }) => {
  const [code, setCode] = useState("");
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.trim()) onSubmit(code.trim());
      }}
    >
      <p className="text-center text-sm text-ink-2">Enter the 6-digit code from your authenticator app.</p>
      <LoginField
        id="two-step-code"
        label="Code"
        icon={ShieldCheck}
        autoComplete="one-time-code"
        placeholder="6-digit code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        hint="Lost your phone? Type one of your recovery codes."
        disabled={disabled}
        autoFocus
        required
      />
      <Button type="submit" variant="primary" isLoading={disabled} disabled={!code.trim()} className={AUTH_BUTTON}>
        Verify
      </Button>
      <button type="button" onClick={onBack} className="mx-auto block text-xs font-semibold text-primary hover:underline">
        Back to sign in
      </button>
    </form>
  );
};
