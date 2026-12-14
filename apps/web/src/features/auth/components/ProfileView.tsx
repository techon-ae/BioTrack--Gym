import React, { useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Avatar, Button, Card, StatusBadge } from "@biometric/ui";
import type { AuthUser } from "@biometric/shared";
import { SettingRow, SettingsPanel } from "@/components/SettingRow";
import { accountName } from "../../users/lib/account-name";
import { ROLE_META } from "../../users/components/role-permissions/role-meta";
import { twoStepApi } from "../services/two-step.service";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { TwoStepDialog } from "./TwoStepDialog";
import { tr } from "@/i18n";

/** The signed-in person's own account: who they are, their password and two-step sign-in. */
export const ProfileView: React.FC<{ user: AuthUser }> = ({ user }) => {
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [twoStepOpen, setTwoStepOpen] = useState(false);
  // The same query as the dialog, so turning it on or off shows here at once.
  const twoStep = useQuery({ queryKey: ["auth", "two-step"], queryFn: twoStepApi.status });
  const on = twoStep.data?.enabled ?? false;
  const role = user.customRoleName ?? tr(ROLE_META.find((r) => r.id === user.role)?.label ?? user.role);

  return (
    <div className="max-w-3xl space-y-5">
      <Card className="flex flex-wrap items-center gap-4 p-5">
        <Avatar name={accountName(user)} tone="blue" className="h-14 w-14 text-base" />
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-ink">{accountName(user)}</h2>
          <p className="text-sm text-ink-2">
            {role}
            {user.branchName ? `, ${user.branchName}` : ""}
          </p>
        </div>
      </Card>

      <SettingsPanel title={tr("Sign-in and security")}>
        <SettingRow
          icon={KeyRound}
          title={tr("Password")}
          description={tr("Changing it signs your other devices out.")}
          control={
            <Button size="sm" variant="outline" onClick={() => setPasswordOpen(true)}>
              {tr("Change password")}
            </Button>
          }
        />
        <SettingRow
          icon={ShieldCheck}
          title={tr("Two-step sign-in")}
          description={
            on
              ? tr("Signing in asks for a code from your phone. Recovery codes left: {recoveryCodesLeft}.", { recoveryCodesLeft: twoStep.data?.recoveryCodesLeft })
              : tr("Add a code from an app on your phone, so a password alone is not enough.")
          }
          control={
            <>
              {twoStep.data && <StatusBadge status={on ? "ACTIVE" : "INACTIVE"} label={on ? tr("On") : tr("Off")} />}
              <Button size="sm" variant="outline" disabled={!twoStep.data} onClick={() => setTwoStepOpen(true)}>
                {on ? tr("Turn off") : tr("Turn on")}
              </Button>
            </>
          }
        />
      </SettingsPanel>

      <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
      <TwoStepDialog open={twoStepOpen} onOpenChange={setTwoStepOpen} />
    </div>
  );
};
