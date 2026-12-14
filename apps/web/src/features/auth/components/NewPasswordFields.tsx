import React, { useState } from "react";
import { Eye, EyeOff, Lock, Sparkles } from "lucide-react";
import { Button, Input } from "@biometric/ui";
import { PASSWORD_HINT, generatePassword, passwordProblem } from "@biometric/shared";
import { LoginField } from "./LoginField";
import { useT } from "@/i18n";
import { tr } from "@/i18n";

export interface NewPassword {
  password: string;
  repeat: string;
}

export const EMPTY_NEW_PASSWORD: NewPassword = { password: "", repeat: "" };

/** Whether the two boxes can be sent: the rule is met and both are the same. */
export const newPasswordReady = (value: NewPassword) =>
  passwordProblem(value.password) === null && value.password === value.repeat;

const Box: React.FC<{
  id: string;
  label: string;
  type: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  signIn: boolean;
}> = ({ onChange, hint, signIn, ...props }) =>
  signIn ? (
    <LoginField {...props} hint={hint} icon={Lock} autoComplete="new-password" onChange={(e) => onChange(e.target.value)} required />
  ) : (
    <Input {...props} helperText={hint} autoComplete="new-password" onChange={(e) => onChange(e.target.value)} required />
  );

/** "New password" and "type it again", with the rule, show/hide and a generator. */
export const NewPasswordFields: React.FC<{
  value: NewPassword;
  onChange: (value: NewPassword) => void;
  /** The look of the signed-out pages. */
  signIn?: boolean;
}> = ({ value, onChange, signIn = false }) => {
  const t = useT();
  const [shown, setShown] = useState(false);
  const problem = value.password ? passwordProblem(value.password) : null;
  const mismatch = value.repeat && value.repeat !== value.password ? t("The two passwords are not the same.") : undefined;

  return (
    <div className="space-y-3">
      <Box
        id="new-password"
        label={t("New password")}
        type={shown ? "text" : "password"}
        value={value.password}
        onChange={(password) => onChange({ ...value, password })}
        error={problem ? tr(problem) : undefined}
        hint={tr(PASSWORD_HINT)}
        signIn={signIn}
      />
      <Box
        id="repeat-password"
        label={t("Type the new password again")}
        type={shown ? "text" : "password"}
        value={value.repeat}
        onChange={(repeat) => onChange({ ...value, repeat })}
        error={mismatch}
        signIn={signIn}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setShown((s) => !s)}>
          {shown ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
          {t(shown ? "Hide" : "Show")}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => {
            const password = generatePassword();
            onChange({ password, repeat: password });
            setShown(true);
          }}
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {t("Generate one")}
        </Button>
      </div>
    </div>
  );
};
