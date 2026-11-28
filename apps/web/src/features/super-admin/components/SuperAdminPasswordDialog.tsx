import React, { useEffect, useState } from "react";
import { FormDialog, Input, toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { EMPTY_NEW_PASSWORD, NewPasswordFields, newPasswordReady } from "../../auth/components/NewPasswordFields";
import { superAdminApi } from "../services/super-admin.service";

/** The Super Admin changes their own password. */
export const SuperAdminPasswordDialog: React.FC<{ open: boolean; onOpenChange: (open: boolean) => void }> = ({ open, onOpenChange }) => {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState(EMPTY_NEW_PASSWORD);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCurrent("");
    setNext(EMPTY_NEW_PASSWORD);
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await superAdminApi.changePassword(current, next.password);
      toast.success(res.message);
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err, "Could not change the password."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Change password"
      description="Other devices signed in as Super Admin will be signed out."
      onSubmit={submit}
      submitLabel="Change password"
      loadingLabel="Saving..."
      isLoading={saving}
      submitDisabled={!current || !newPasswordReady(next)}
    >
      <div className="space-y-3">
        <Input
          id="sa-current-password"
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          required
        />
        <NewPasswordFields value={next} onChange={setNext} />
      </div>
    </FormDialog>
  );
};
