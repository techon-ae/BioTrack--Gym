import React, { useCallback, useState } from "react";
import { useIsFetching, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, RefreshCw } from "lucide-react";
import { Breadcrumb, Button, ConfirmDialog, PageHeader, toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { useSuperAdminAuth } from "../context/SuperAdminAuthContext";
import { superAdminApi, superAdminKeys, type CompanyItem, type Plan } from "../services/super-admin.service";
import { CompaniesView } from "../components/CompaniesView";
import { CreateCompanyModal } from "../components/CreateCompanyModal";
import { SuperAdminAuditView } from "../components/SuperAdminAuditView";
import { SuperAdminDevicesView } from "../components/SuperAdminDevicesView";
import { SuperAdminSidebar } from "../components/SuperAdminSidebar";
import { PlanDialog } from "../components/subscriptions/PlanDialog";
import { SubscriptionDialog } from "../components/subscriptions/SubscriptionDialog";
import { SubscriptionsView } from "../components/subscriptions/SubscriptionsView";
import { NAV_SECTIONS, PAGE_TEXT, type SuperAdminTab } from "../lib/pages";

const PAGE_ICON = new Map(NAV_SECTIONS.flatMap((s) => s.items.map((i) => [i.id, i.icon] as const)));

/** The Super Admin console, in the same frame as the client app: menu on the grey page, content in one panel. */
export const SuperAdminDashboardPage: React.FC = () => {
  const { admin, logout } = useSuperAdminAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<SuperAdminTab>("companies");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [suspending, setSuspending] = useState<CompanyItem | null>(null);
  const companies = useQuery({ queryKey: superAdminKeys.companies, queryFn: superAdminApi.getCompanies });
  const plans = useQuery({ queryKey: superAdminKeys.plans, queryFn: superAdminApi.getPlans });
  const subscriptions = useQuery({ queryKey: superAdminKeys.subscriptions, queryFn: superAdminApi.getSubscriptions });
  // null: closed. An empty company id: the person picks the company in the dialog.
  const [subscribing, setSubscribing] = useState<{ companyId: string } | null>(null);
  // null: closed. "new": add a plan.
  const [planOpen, setPlanOpen] = useState<Plan | "new" | null>(null);
  const subscribe = useCallback((company: CompanyItem) => setSubscribing({ companyId: company.id }), []);
  const isFetching = useIsFetching({ queryKey: superAdminKeys.all }) > 0;
  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: superAdminKeys.all }), [queryClient]);

  const suspend = useMutation({
    mutationFn: (company: CompanyItem) => superAdminApi.suspendCompany(company.id),
    onSuccess: (res) => {
      toast.warning(res.message);
      setSuspending(null);
      void refresh();
    },
    onError: (err) => toast.error(errorMessage(err, "Could not suspend the company.")),
  });
  const { mutate: reactivate } = useMutation({
    mutationFn: (company: CompanyItem) => superAdminApi.reactivateCompany(company.id),
    onSuccess: (res) => {
      toast.success(res.message);
      void refresh();
    },
    onError: (err) => toast.error(errorMessage(err, "Could not reactivate the company.")),
  });

  const page = PAGE_TEXT[activeTab];

  return (
    <div className="flex h-dvh overflow-hidden bg-page bg-gradient-to-br from-[#e6e9ee] via-[#dfe3e8] to-[#d8dde4] font-sans">
      <SuperAdminSidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        counts={{ companies: companies.data?.length }}
        admin={admin}
        onLogout={logout}
      />

      <div className="min-w-0 flex-1 p-3 lg:p-4">
        <div className="flex h-full flex-col overflow-hidden rounded-[32px] border border-white/70 bg-panel shadow-float">
          <header className="flex h-16 shrink-0 items-center gap-3 px-6 lg:px-8">
            <Breadcrumb items={[{ label: "Super Admin" }, { label: page.title }]} onHome={() => setActiveTab("companies")} className="flex-1" />
            <Button variant="outline" onClick={() => void refresh()} disabled={isFetching} className="gap-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            {activeTab === "subscriptions" && (
              <>
                <Button variant="outline" onClick={() => setPlanOpen("new")} className="gap-1.5">
                  <Plus className="h-3.5 w-3.5" />
                  New plan
                </Button>
                <Button
                  variant="primary"
                  onClick={() => setSubscribing({ companyId: "" })}
                  disabled={!plans.data?.some((p) => p.isActive)}
                  title={plans.data?.some((p) => p.isActive) ? undefined : "Create a plan first"}
                  className="gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New subscription
                </Button>
              </>
            )}
            {activeTab === "companies" && (
              <Button variant="primary" onClick={() => setIsCreateOpen(true)} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" />
                Add company
              </Button>
            )}
          </header>

          <main className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 pb-8 pt-2 lg:px-8">
            <PageHeader title={page.title} description={page.description} icon={PAGE_ICON.get(activeTab)} />

            {activeTab === "subscriptions" ? (
              <SubscriptionsView
                plans={plans.data ?? []}
                subscriptions={subscriptions.data ?? []}
                isLoading={plans.isLoading || subscriptions.isLoading}
                error={plans.error ?? subscriptions.error}
                onEditPlan={setPlanOpen}
                onChanged={refresh}
              />
            ) : activeTab === "devices" ? (
              <SuperAdminDevicesView />
            ) : activeTab === "audit" ? (
              <SuperAdminAuditView />
            ) : companies.isError ? (
              <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                {errorMessage(companies.error, "Could not load the companies.")}
              </p>
            ) : (
              <CompaniesView
                companies={companies.data ?? []}
                isLoading={companies.isLoading}
                onSuspend={setSuspending}
                onReactivate={reactivate}
                subscriptions={subscriptions.data ?? []}
                onSubscribe={subscribe}
              />
            )}
          </main>
        </div>
      </div>

      <CreateCompanyModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={() => {
          toast.success("Company created with the default rules and its first administrator.");
          void refresh();
        }}
      />
      <PlanDialog plan={planOpen} onClose={() => setPlanOpen(null)} onSaved={() => void refresh()} />
      <SubscriptionDialog
        request={subscribing}
        companies={companies.data ?? []}
        plans={plans.data ?? []}
        subscriptions={subscriptions.data ?? []}
        onClose={() => setSubscribing(null)}
        onSaved={() => void refresh()}
      />
      <ConfirmDialog
        open={suspending !== null}
        onOpenChange={(open) => !open && setSuspending(null)}
        title="Suspend this company?"
        description={`Everyone at "${suspending?.name ?? ""}" is signed out at once and cannot sign in until you reactivate it.`}
        confirmLabel="Suspend"
        variant="danger"
        isLoading={suspend.isPending}
        onConfirm={() => suspending && suspend.mutate(suspending)}
      />
    </div>
  );
};
