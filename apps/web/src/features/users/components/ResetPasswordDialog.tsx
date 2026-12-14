import React, { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { FormDialog, toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { passwordApi } from "../../auth/services/password.service";
import { EMPTY_NEW_PASSWORD, NewPasswordFields, newPasswordReady } from "../../auth/components/NewPasswordFields";
import { accountName } from "../lib/account-name";
import { tr } from "@/i18n";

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
    onError: (err) => toast.error(errorMessage(err, tr("Could not set the password."))),
  });

  return (
    <FormDialog
      open={user !== null}
      onOpenChange={(open) => !open && close()}
      size="sm"
      title={tr("Reset password: {v}", { v: accountName(user) })}
      description={tr("Give the new password to the person yourself. They are signed out everywhere.")}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      submitLabel={tr("Set password")}
      loadingLabel={tr("Saving...")}
      isLoading={save.isPending}
      submitDisabled={!newPasswordReady(next)}
    >
      <NewPasswordFields value={next} onChange={setNext} />
    </FormDialog>
  );
};
