import React, { useCallback, useState } from "react";
import { useIsFetching, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, RefreshCw } from "lucide-react";
import { Breadcrumb, Button, ConfirmDialog, toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { useSuperAdminAuth } from "../context/SuperAdminAuthContext";
import { superAdminApi, superAdminKeys, type CompanyItem } from "../services/super-admin.service";
import { CompaniesView } from "../components/CompaniesView";
import { CompanyDialog } from "../components/CompanyDialog";
import { SuperAdminAuditView } from "../components/SuperAdminAuditView";
import { SuperAdminDevicesView } from "../components/SuperAdminDevicesView";
import { SuperAdminSidebar } from "../components/SuperAdminSidebar";
import { ResetAdminPasswordDialog } from "../components/ResetAdminPasswordDialog";
import { SuperAdminPasswordDialog } from "../components/SuperAdminPasswordDialog";
import { PAGE_TEXT, type SuperAdminTab } from "../lib/pages";
import { tr } from "@/i18n";


/** The Super Admin console, in the same frame as the client app: menu on the grey page, content in one panel. */
export const SuperAdminDashboardPage: React.FC = () => {
  const { admin, logout } = useSuperAdminAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<SuperAdminTab>("companies");
  const [suspending, setSuspending] = useState<CompanyItem | null>(null);
  const companies = useQuery({ queryKey: superAdminKeys.companies, queryFn: superAdminApi.getCompanies });
  // null: closed. "new": add a company; a company: edit it.
  const [editing, setEditing] = useState<CompanyItem | "new" | null>(null);
  const [resetting, setResetting] = useState<CompanyItem | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);
  const isFetching = useIsFetching({ queryKey: superAdminKeys.all }) > 0;
  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: superAdminKeys.all }), [queryClient]);

  const suspend = useMutation({
    mutationFn: (company: CompanyItem) => superAdminApi.suspendCompany(company.id),
    onSuccess: (res) => {
      toast.warning(res.message);
      setSuspending(null);
      void refresh();
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not suspend the company."))),
  });
  const { mutate: reactivate } = useMutation({
    mutationFn: (company: CompanyItem) => superAdminApi.reactivateCompany(company.id),
    onSuccess: (res) => {
      toast.success(res.message);
      void refresh();
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not reactivate the company."))),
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
        onChangePassword={() => setChangingPassword(true)}
      />

      <div className="min-w-0 flex-1 p-3 lg:p-4">
        <div className="flex h-full flex-col overflow-hidden rounded-[32px] border border-white/70 bg-panel shadow-float">
          <header className="flex h-16 shrink-0 items-center gap-3 px-6 lg:px-8">
            <Breadcrumb items={[{ label: tr("Super Admin") }, { label: tr(page.title) }]} onHome={() => setActiveTab("companies")} className="flex-1" />
            <Button variant="outline" onClick={() => void refresh()} disabled={isFetching} className="gap-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              {tr("Refresh")}
            </Button>
            {activeTab === "companies" && (
              <Button variant="primary" onClick={() => setEditing("new")} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" />
                {tr("Add company")}
              </Button>
            )}
          </header>

          <main data-fill-area className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 pb-8 pt-2 lg:px-8">
            <h1 className="sr-only">{tr(page.title)}</h1>

            {activeTab === "devices" ? (
              <SuperAdminDevicesView />
            ) : activeTab === "audit" ? (
              <SuperAdminAuditView />
            ) : companies.isError ? (
              <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                {errorMessage(companies.error, tr("Could not load the companies."))}
              </p>
            ) : (
              <CompaniesView
                companies={companies.data ?? []}
                isLoading={companies.isLoading}
                onSuspend={setSuspending}
                onReactivate={reactivate}
                onEdit={setEditing}
                onResetPassword={setResetting}
              />
            )}
          </main>
        </div>
      </div>

      <ResetAdminPasswordDialog company={resetting} onClose={() => setResetting(null)} />
      <SuperAdminPasswordDialog open={changingPassword} onOpenChange={setChangingPassword} />
      <CompanyDialog company={editing} onClose={() => setEditing(null)} onSaved={() => void refresh()} />
      <ConfirmDialog
        open={suspending !== null}
        onOpenChange={(open) => !open && setSuspending(null)}
        title={tr("Suspend this company?")}
        description={tr("Everyone at \"{v}\" is signed out at once and cannot sign in until you reactivate it.", { v: suspending?.name ?? "" })}
        confirmLabel={tr("Suspend")}
        variant="danger"
        isLoading={suspend.isPending}
        onConfirm={() => suspending && suspend.mutate(suspending)}
      />
    </div>
  );
};
