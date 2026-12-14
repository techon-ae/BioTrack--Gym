import React, { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormDialog, Input, toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { usersApi, type UserAccountItem } from "../services/users.service";
import { accountName } from "../lib/account-name";
import { tr } from "@/i18n";

/** Sets the email an account signs in with, for example for an older account that has none. */
export const ChangeEmailDialog: React.FC<{ user: UserAccountItem | null; onClose: () => void }> = ({ user, onClose }) => {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  useEffect(() => setEmail(user?.email ?? ""), [user]);

  const save = useMutation({
    mutationFn: () => usersApi.setEmail(user!.id, email.trim()),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries();
      onClose();
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not change the email."))),
  });

  return (
    <FormDialog
      open={user !== null}
      onOpenChange={(open) => !open && onClose()}
      size="sm"
      title={tr("Email of {v}", { v: accountName(user) })}
      description={tr("The person signs in with this address, and password reset links go to it.")}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      submitLabel={tr("Save email")}
      loadingLabel={tr("Saving...")}
      isLoading={save.isPending}
      submitDisabled={!email.trim() || email.trim().toLowerCase() === (user?.email ?? "").toLowerCase()}
    >
      <Input id="account-email" label={tr("Email")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={tr("name@company.com")} required />
    </FormDialog>
  );
};
