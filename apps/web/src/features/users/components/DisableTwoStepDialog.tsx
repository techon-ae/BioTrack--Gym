import React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ConfirmDialog, toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { usersApi, type UserAccountItem } from "../services/users.service";
import { accountName } from "../lib/account-name";
import { tr } from "@/i18n";

/** For a person who lost their phone: their account then signs in with the password only. */
export const DisableTwoStepDialog: React.FC<{ user: UserAccountItem | null; onClose: () => void }> = ({ user, onClose }) => {
  const queryClient = useQueryClient();
  const disable = useMutation({
    mutationFn: (id: string) => usersApi.disableTwoStep(id),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ["users"] });
      onClose();
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not turn off two-step sign-in."))),
  });

  return (
    <ConfirmDialog
      open={user !== null}
      onOpenChange={(open) => !open && onClose()}
      title={tr("Turn off two-step sign-in?")}
      description={user ? tr("{v} will sign in with the password only. Check it is really them asking.", { v: accountName(user) }) : ""}
      confirmLabel={tr("Turn off")}
      variant="danger"
      isLoading={disable.isPending}
      onConfirm={() => user && disable.mutate(user.id)}
    />
  );
};
