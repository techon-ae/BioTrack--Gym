import React, { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { PASSWORD_HINT, passwordProblem } from "@biometric/shared";
import { Button, Card, Field, Notice, Screen, T } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { colors } from "@/theme";

export default function Password() {
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [repeat, setRepeat] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () => api("/auth/me/password", { method: "PATCH", body: { currentPassword, newPassword } }),
    onSuccess: () => {
      setCurrent("");
      setNew("");
      setRepeat("");
    },
  });

  const submit = () => {
    save.reset();
    const found = !currentPassword ? "Enter your current password." : (passwordProblem(newPassword) ?? (newPassword !== repeat ? "The two new passwords are not the same." : null));
    setProblem(found);
    if (!found) save.mutate();
  };

  const secret = { secureTextEntry: true, autoCapitalize: "none", autoCorrect: false } as const;
  return (
    <Screen back title="Change password">
      <Card>
        <Field label="Current password" value={currentPassword} onChangeText={setCurrent} autoComplete="current-password" {...secret} />
        <Field label="New password" value={newPassword} onChangeText={setNew} autoComplete="new-password" {...secret} />
        <Field label="New password again" value={repeat} onChangeText={setRepeat} autoComplete="new-password" {...secret} />
        <T size={12} color={colors.ink2}>
          {PASSWORD_HINT} Your other devices are signed out.
        </T>
        <Notice message={problem ?? (save.error ? errorMessage(save.error) : null)} />
        <Notice tone="success" message={save.isSuccess ? "Password changed." : null} />
        <Button label="Change password" loading={save.isPending} onPress={submit} />
      </Card>
    </Screen>
  );
}
