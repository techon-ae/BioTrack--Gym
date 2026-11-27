import React from "react";
import { KeyRound } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, ToggleGroup, ToggleGroupItem, toast } from "@biometric/ui";
import { PASSWORD_LEVELS, PASSWORD_RULES, type PasswordLevel } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { passwordApi, passwordPolicyKey, usePasswordPolicy } from "../../auth/services/password.service";

/** Company admin: how strong new passwords must be. */
export const PasswordPolicyCard: React.FC = () => {
  const queryClient = useQueryClient();
  const policy = usePasswordPolicy();
  const save = useMutation({
    mutationFn: passwordApi.setPolicy,
    onSuccess: (data) => {
      queryClient.setQueryData(passwordPolicyKey, data);
      toast.success(`Password rule set to ${PASSWORD_RULES[data.level].label.toLowerCase()}.`);
    },
    onError: (err) => toast.error(errorMessage(err, "Could not save the password rule.")),
  });

  return (
    <Card className="mt-6 max-w-2xl border border-slate-200 bg-white p-6">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary" aria-hidden="true">
          <KeyRound className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <h2 className="text-base font-semibold text-slate-900">Password strength</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {policy.data ? policy.text : "Loading..."} It applies to new passwords; people keep their current one until they change it.
            After 5 wrong passwords an account is locked for 15 minutes.
          </p>
          <ToggleGroup
            type="single"
            variant="segmented"
            className="mt-3"
            aria-label="Password strength"
            value={policy.data?.level ?? ""}
            disabled={!policy.data || save.isPending}
            onValueChange={(v: string) => v && save.mutate(v as PasswordLevel)}
          >
            {PASSWORD_LEVELS.map((level) => (
              <ToggleGroupItem key={level} value={level}>
                {PASSWORD_RULES[level].label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </div>
    </Card>
  );
};
