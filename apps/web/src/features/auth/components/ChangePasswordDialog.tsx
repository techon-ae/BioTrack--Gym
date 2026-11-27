import React, { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { FormDialog, Input, toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { passwordApi, usePasswordPolicy } from "../services/password.service";
import { EMPTY_NEW_PASSWORD, NewPasswordFields, newPasswordReady } from "./NewPasswordFields";

/** The signed-in person changes their own password. */
export const ChangePasswordDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  username?: string;
}> = ({ open, onOpenChange, username }) => {
  const policy = usePasswordPolicy(open);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState(EMPTY_NEW_PASSWORD);

  const close = (value: boolean) => {
    if (!value) {
      setCurrent("");
      setNext(EMPTY_NEW_PASSWORD);
    }
    onOpenChange(value);
  };
  const save = useMutation({
    mutationFn: () => passwordApi.changeOwn(current, next.password),
    onSuccess: (res) => {
      toast.success(res.message);
      close(false);
    },
    onError: (err) => toast.error(errorMessage(err, "Could not change the password.")),
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={close}
      size="sm"
      title="Change password"
      description="Other devices signed in to your account will be signed out."
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      submitLabel="Change password"
      loadingLabel="Saving..."
      isLoading={save.isPending}
      submitDisabled={!current || !newPasswordReady(next, policy.level, username)}
    >
      <div className="space-y-3">
        <Input
          id="current-password"
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          required
        />
        <NewPasswordFields value={next} onChange={setNext} level={policy.level} username={username} />
      </div>
    </FormDialog>
  );
};
