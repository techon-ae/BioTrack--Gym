import React from "react";
import {
  Button,
  EmptyState,
  Skeleton,
  Sliders,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@biometric/ui";
import { Role } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { useRuleSet, useRuleSetList } from "../hooks/useRuleSets";
import { RuleSetEditor, type RuleAccess } from "./RuleSetEditor";
import { ScopedRuleSetsTab } from "./ScopedRuleSetsTab";
import { RuleOrderGuide } from "./RuleOrderGuide";

export type BranchFocus = { id: string; name: string } | null;

interface RulesViewProps {
  can: CanFn;
  userRole?: Role | string;
  /** Branch picked in the header. Rules are company-wide; the branch only narrows what is listed. */
  branch: BranchFocus;
}

/**
 * The rule book: one Global rule set for the whole company, plus department, group and
 * personal rule sets for people who work differently. The most specific one wins.
 */
export const RulesView: React.FC<RulesViewProps> = ({ can, userRole, branch }) => {
  // A rule set can cover several branches, so Branch Admins only ever read rules.
  const branchAdmin = userRole === Role.BRANCH_ADMIN;
  const access: RuleAccess = {
    canEdit: !branchAdmin && can("policy_rules", "update"),
    canCreate: !branchAdmin && can("policy_rules", "create"),
    canToggle: !branchAdmin && can("policy_rules", "delete"),
  };

  const globals = useRuleSetList("GLOBAL");
  const globalId = globals.data?.[0]?.id;

  return (
    <div className="space-y-6">
      <RuleOrderGuide branch={branch} />

      <Tabs defaultValue="global">
        <TabsList aria-label="Rule set level">
          <TabsTrigger value="global">Global</TabsTrigger>
          <TabsTrigger value="department">Department</TabsTrigger>
          <TabsTrigger value="group">Group</TabsTrigger>
          <TabsTrigger value="personal">Personal</TabsTrigger>
        </TabsList>

        <TabsContent value="global" className="pt-6">
          <GlobalRules id={globalId} loading={globals.isLoading} error={globals.error} retry={globals.refetch} access={access} />
        </TabsContent>
        <TabsContent value="department" className="pt-6">
          <ScopedRuleSetsTab scope="DEPARTMENT" access={access} globalId={globalId} branch={branch} />
        </TabsContent>
        <TabsContent value="group" className="pt-6">
          <ScopedRuleSetsTab scope="GROUP" access={access} globalId={globalId} branch={branch} />
        </TabsContent>
        <TabsContent value="personal" className="pt-6">
          <ScopedRuleSetsTab scope="EMPLOYEE" access={access} globalId={globalId} branch={branch} />
        </TabsContent>
      </Tabs>
    </div>
  );
};

const GlobalRules: React.FC<{
  id: string | undefined;
  loading: boolean;
  error: Error | null;
  retry: () => void;
  access: RuleAccess;
}> = ({ id, loading, error, retry, access }) => {
  const detail = useRuleSet(id ?? null);

  if (error || detail.error) {
    return (
      <EmptyState
        icon={Sliders}
        title="Rules could not be loaded"
        description={(error ?? detail.error)?.message}
        action={
          <Button size="sm" variant="outline" onClick={retry}>
            Try again
          </Button>
        }
      />
    );
  }
  if (loading || detail.isLoading) return <Skeleton className="h-96 w-full rounded-2xl" />;
  if (!detail.data) {
    return (
      <EmptyState
        icon={Sliders}
        title="No Global rule set"
        description="Every company should have one. Ask a system administrator to run the database seed."
      />
    );
  }
  return <RuleSetEditor key={detail.data.id} detail={detail.data} access={access} branch={null} />;
};
