import React, { useEffect, useState } from "react";
import { FormDialog, Select, Switch, toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { EMPTY_NEW_PASSWORD, NewPasswordFields, newPasswordReady } from "../../auth/components/NewPasswordFields";
import { superAdminApi, type CompanyItem } from "../services/super-admin.service";
import { tr } from "@/i18n";

/** Sets a new password for one of a company's admins, for a customer who is locked out. */
export const ResetAdminPasswordDialog: React.FC<{ company: CompanyItem | null; onClose: () => void }> = ({ company, onClose }) => {
  const [userId, setUserId] = useState("");
  const [next, setNext] = useState(EMPTY_NEW_PASSWORD);
  const [saving, setSaving] = useState(false);
  const [turnOffTwoStep, setTurnOffTwoStep] = useState(false);

  useEffect(() => {
    setUserId(company?.admins[0]?.id ?? "");
    setNext(EMPTY_NEW_PASSWORD);
    setTurnOffTwoStep(false);
  }, [company]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company) return;
    setSaving(true);
    try {
      const res = await superAdminApi.resetAdminPassword(company.id, userId, next.password, turnOffTwoStep);
      toast.success(res.message);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not set the password.")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDialog
      open={company !== null}
      onOpenChange={(open) => !open && onClose()}
      size="sm"
      title={tr("Reset admin password")}
      description={tr("{v}: the account is signed out everywhere. Give the new password to the person safely.", { v: company?.name ?? "" })}
      onSubmit={submit}
      submitLabel={tr("Set password")}
      loadingLabel={tr("Saving...")}
      isLoading={saving}
      submitDisabled={!userId || !newPasswordReady(next)}
    >
      <div className="space-y-3">
        <Select id="reset-admin" label={tr("Company admin")} value={userId} onChange={(e) => setUserId(e.target.value)} required>
          {company?.admins.map((a) => (
            <option key={a.id} value={a.id}>
              {a.email}
            </option>
          ))}
        </Select>
        <NewPasswordFields value={next} onChange={setNext} />
        <div className="flex items-center justify-between gap-4">
          <label htmlFor="reset-two-step" className="text-sm text-ink">
            {tr("Also turn off two-step sign-in")}
            <span className="block text-xs text-ink-2">{tr("Only if the person lost their phone.")}</span>
          </label>
          <Switch id="reset-two-step" checked={turnOffTwoStep} onCheckedChange={setTurnOffTwoStep} />
        </div>
      </div>
    </FormDialog>
  );
};
