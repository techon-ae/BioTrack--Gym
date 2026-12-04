import React from "react";
import { Briefcase, Building2, CalendarDays, Clock, Map as MapIcon, MapPin, Shield, ShieldCheck, Sliders, Smartphone, Users } from "lucide-react";
import { useAuth } from "../../auth/hooks/useAuth";
import { SettingRow, SettingsPanel } from "@/components/SettingRow";
import { AttendanceLockSetting } from "../../attendance/components/AttendanceLockSetting";
import { ApprovalStepsSetting } from "../../requests/components/ApprovalStepsSetting";
import { RequestEmailsSetting } from "../../requests/components/RequestEmailsSetting";
import { FaceCheckSetting } from "../../punches/components/FaceCheckSetting";
import { RemarkRequiredSetting } from "../../punches/components/RemarkRequiredSetting";

interface SettingsOverviewProps {
  /** Company admin: also the settings changed right on this page. */
  isCompanyAdmin: boolean;
  canSeeUsers: boolean;
  canSeeRoles: boolean;
  canSeeAudit: boolean;
  canSeeRules: boolean;
  canSeeBranches: boolean;
  accounts: { total: number; active: number };
  roleCount: number;
  branchCount: number | null;
  onOpenTab: (tab: "users" | "permissions" | "audit" | "display" | "company") => void;
  onOpenPage: (tab: string) => void;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The Settings start page: every setting as one line, grouped, with its current value beside it. */
export const SettingsOverview: React.FC<SettingsOverviewProps> = (props) => {
  const { isCompanyAdmin, canSeeUsers, canSeeRoles, canSeeAudit, canSeeRules, canSeeBranches } = props;
  const { accounts, roleCount, branchCount, onOpenTab, onOpenPage } = props;
  const off = accounts.total - accounts.active;
  const hasApp = Boolean(useAuth().user?.mobileApp);

  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <div className="space-y-5">
        {hasApp && isCompanyAdmin && (
          <SettingsPanel title="Phone app">
            <SettingRow
              icon={Smartphone}
              title="Who can punch from the app"
              description="Open a rule set, then App punching: off, only at their branch, or anywhere."
              onOpen={() => onOpenPage("rules")}
            />
            <SettingRow
              icon={MapPin}
              title="Punching areas"
              description="Put each branch on the map and choose how close people must be."
              onOpen={() => onOpenPage("branches")}
            />
            <FaceCheckSetting />
            <RemarkRequiredSetting />
            <SettingRow icon={MapIcon} title="Punch map" description="Open Punches and choose Map to see where people punched." onOpen={() => onOpenPage("punches")} />
          </SettingsPanel>
        )}
        {(canSeeUsers || canSeeRoles || canSeeAudit) && (
          <SettingsPanel title="People and access">
            {canSeeUsers && (
              <SettingRow
                icon={Users}
                title="Accounts"
                description="Create logins and choose whose data each person can see."
                value={off > 0 ? `${accounts.active} active, ${off} off` : plural(accounts.total, "account")}
                onOpen={() => onOpenTab("users")}
              />
            )}
            {canSeeRoles && (
              <SettingRow
                icon={Shield}
                title="Roles and permissions"
                description="What each role can do. Add your own roles."
                value={plural(roleCount, "role")}
                onOpen={() => onOpenTab("permissions")}
              />
            )}
            {canSeeAudit && (
              <SettingRow
                icon={ShieldCheck}
                title="Activity log"
                description="Who signed in, changed a role or approved a request, and when."
                onOpen={() => onOpenTab("audit")}
              />
            )}
          </SettingsPanel>
        )}

        <SettingsPanel title="General">
          {isCompanyAdmin && (
            <SettingRow
              icon={Briefcase}
              title="Company profile"
              description="Name, address, contact details and logo."
              onOpen={() => onOpenTab("company")}
            />
          )}
          {canSeeBranches && (
            <SettingRow
              icon={Building2}
              title="Branches"
              description="Your company's locations."
              value={branchCount === null ? undefined : plural(branchCount, "branch", "branches")}
              onOpen={() => onOpenPage("branches")}
            />
          )}
          <SettingRow icon={Clock} title="Time format" description="Show times as 12-hour or 24-hour." onOpen={() => onOpenTab("display")} />
        </SettingsPanel>
      </div>

      {(canSeeRules || isCompanyAdmin) && (
        <SettingsPanel title="Attendance">
          {canSeeRules && (
            <>
              <SettingRow
                icon={Sliders}
                title="Rules"
                description="Weekends, overtime, late and early limits, and alerts."
                onOpen={() => onOpenPage("rules")}
              />
              <SettingRow
                icon={CalendarDays}
                title="Holidays"
                description="Days off for everyone, or for chosen departments, groups or employees."
                onOpen={() => onOpenPage("holidays")}
              />
            </>
          )}
          {isCompanyAdmin && (
            <>
              <AttendanceLockSetting />
              <ApprovalStepsSetting />
              <RequestEmailsSetting />
            </>
          )}
        </SettingsPanel>
      )}
    </div>
  );
};
