import React, { useState } from "react";
import { Eye, EyeOff, Sparkles } from "lucide-react";
import { Button, Input } from "@biometric/ui";
import { PASSWORD_RULES, generatePassword, passwordProblem, type PasswordLevel } from "@biometric/shared";

export interface NewPassword {
  password: string;
  repeat: string;
}

export const EMPTY_NEW_PASSWORD: NewPassword = { password: "", repeat: "" };

/** Whether the two boxes can be sent: the rule is met and both are the same. */
export const newPasswordReady = (value: NewPassword, level: PasswordLevel, username?: string) =>
  passwordProblem(value.password, level, username) === null && value.password === value.repeat;

/** "New password" and "type it again", with the company's rule, show/hide and a generator. */
export const NewPasswordFields: React.FC<{
  value: NewPassword;
  onChange: (value: NewPassword) => void;
  level: PasswordLevel;
  username?: string;
}> = ({ value, onChange, level, username }) => {
  const [shown, setShown] = useState(false);
  const problem = value.password ? passwordProblem(value.password, level, username) : null;
  const mismatch = value.repeat && value.repeat !== value.password ? "The two passwords are not the same." : undefined;

  return (
    <div className="space-y-3">
      <Input
        id="new-password"
        label="New password"
        type={shown ? "text" : "password"}
        autoComplete="new-password"
        value={value.password}
        onChange={(e) => onChange({ ...value, password: e.target.value })}
        error={problem ?? undefined}
        helperText={PASSWORD_RULES[level].text}
        required
      />
      <Input
        id="repeat-password"
        label="Type the new password again"
        type={shown ? "text" : "password"}
        autoComplete="new-password"
        value={value.repeat}
        onChange={(e) => onChange({ ...value, repeat: e.target.value })}
        error={mismatch}
        required
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setShown((s) => !s)}>
          {shown ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
          {shown ? "Hide" : "Show"}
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
          Generate one
        </Button>
      </div>
    </div>
  );
};
