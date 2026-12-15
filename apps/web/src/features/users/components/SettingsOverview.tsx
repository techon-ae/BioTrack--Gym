import React from "react";
import { Briefcase, Building2, Clock, MessageCircle, Settings2, Shield, ShieldCheck, Users } from "lucide-react";
import { SettingRow, SettingsPanel } from "@/components/SettingRow";
import { tr } from "@/i18n";

interface SettingsOverviewProps {
  /** Company admin: also the settings changed right on this page. */
  isCompanyAdmin: boolean;
  canSeeUsers: boolean;
  canSeeRoles: boolean;
  canSeeAudit: boolean;
  canSeeBranches: boolean;
  accounts: { total: number; active: number };
  roleCount: number;
  branchCount: number | null;
  onOpenTab: (tab: "users" | "permissions" | "audit" | "display" | "company" | "system-settings" | "whatsapp") => void;
  onOpenPage: (tab: string) => void;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${tr(n === 1 ? one : many)}`;

/** The Settings start page: every setting as one line, grouped, with its current value beside it. */
export const SettingsOverview: React.FC<SettingsOverviewProps> = (props) => {
  const { isCompanyAdmin, canSeeUsers, canSeeRoles, canSeeAudit, canSeeBranches } = props;
  const { accounts, roleCount, branchCount, onOpenTab, onOpenPage } = props;
  const off = accounts.total - accounts.active;

  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <div className="space-y-5">
        {(canSeeUsers || canSeeRoles || canSeeAudit) && (
          <SettingsPanel title={tr("People and access")}>
            {canSeeUsers && (
              <SettingRow
                icon={Users}
                title={tr("Accounts")}
                description={tr("Create logins and choose whose data each person can see.")}
                value={off > 0 ? tr("{active} active, {off} off", { active: accounts.active, off }) : plural(accounts.total, "account")}
                onOpen={() => onOpenTab("users")}
              />
            )}
            {canSeeRoles && (
              <SettingRow
                icon={Shield}
                title={tr("Roles and permissions")}
                description={tr("What each role can do. Add your own roles.")}
                value={plural(roleCount, "role")}
                onOpen={() => onOpenTab("permissions")}
              />
            )}
            {canSeeAudit && (
              <SettingRow
                icon={ShieldCheck}
                title={tr("Activity log")}
                description={tr("Who signed in or changed something, and when.")}
                onOpen={() => onOpenTab("audit")}
              />
            )}
          </SettingsPanel>
        )}

        <SettingsPanel title={tr("General")}>
          {isCompanyAdmin && (
            <SettingRow
              icon={Briefcase}
              title={tr("Company profile")}
              description={tr("Name, address, contact details and logo.")}
              onOpen={() => onOpenTab("company")}
            />
          )}
          {isCompanyAdmin && (
            <>
              <SettingRow
                icon={Settings2}
                title={tr("System settings")}
                description={tr("Tax, email, member rules and device options.")}
                onOpen={() => onOpenTab("system-settings")}
              />
              <SettingRow
                icon={MessageCircle}
                title={tr("WhatsApp")}
                description={tr("Reminders and the messages members receive.")}
                onOpen={() => onOpenTab("whatsapp")}
              />
            </>
          )}
          {canSeeBranches && (
            <SettingRow
              icon={Building2}
              title={tr("Branches")}
              description={tr("Your company's locations.")}
              value={branchCount === null ? undefined : plural(branchCount, "branch", "branches")}
              onOpen={() => onOpenPage("branches")}
            />
          )}
          <SettingRow icon={Clock} title={tr("Time format")} description={tr("Show times as 12-hour or 24-hour.")} onOpen={() => onOpenTab("display")} />
        </SettingsPanel>
      </div>

    </div>
  );
};
