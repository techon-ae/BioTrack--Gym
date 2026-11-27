import React, { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { FormDialog, toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { passwordApi } from "../../auth/services/password.service";
import { EMPTY_NEW_PASSWORD, NewPasswordFields, newPasswordReady } from "../../auth/components/NewPasswordFields";
import { accountName } from "../lib/account-name";

/** An administrator sets a new password for another account. */
export const ResetPasswordDialog: React.FC<{
  user: { id: string; username: string; email: string | null } | null;
  onClose: () => void;
}> = ({ user, onClose }) => {
  const [next, setNext] = useState(EMPTY_NEW_PASSWORD);
  const close = () => {
    setNext(EMPTY_NEW_PASSWORD);
    onClose();
  };
  const save = useMutation({
    mutationFn: () => passwordApi.setForUser(user!.id, next.password),
    onSuccess: (res) => {
      toast.success(res.message);
      close();
    },
    onError: (err) => toast.error(errorMessage(err, "Could not set the password.")),
  });

  return (
    <FormDialog
      open={user !== null}
      onOpenChange={(open) => !open && close()}
      size="sm"
      title={`Reset password: ${accountName(user)}`}
      description="Give the new password to the person yourself. They are signed out everywhere."
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      submitLabel="Set password"
      loadingLabel="Saving..."
      isLoading={save.isPending}
      submitDisabled={!newPasswordReady(next)}
    >
      <NewPasswordFields value={next} onChange={setNext} />
    </FormDialog>
  );
};
